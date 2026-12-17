<script setup name="GadCanteenEmployeeEligibility" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeEmployeeEligibilityStatus,
  confirmEmployeeEligibility,
  createEmployeeEligibility,
  getEmployeeEligibility,
  listEmployeeEligibilities,
  updateEmployeeEligibility
} from '@/api/gad/canteen/employee-eligibility'
import { listCanteens } from '@/api/gad/canteen/canteen'
import { listMealPeriods } from '@/api/gad/canteen/meal-period'
import { listEligibilityRules } from '@/api/gad/canteen/eligibility-rule'
import {
  ELIGIBILITY_SOURCE_TYPE_OPTIONS,
  ELIGIBILITY_STATUS_OPTIONS,
  eligibilitySourceTypeLabel,
  eligibilityStatusLabel,
  eligibilityStatusTagType,
  type EmployeeEligibilityVO
} from '@/types/gad/canteen/employee-eligibility'
import type { CanteenVO } from '@/types/gad/canteen/canteen'
import type { MealPeriodVO } from '@/types/gad/canteen/meal-period'
import type { EligibilityRuleVO } from '@/types/gad/canteen/eligibility-rule'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07.10 员工就餐资格记录（菜单组件 gad/canteen/base/employee-eligibility/index）。
 *
 * - 覆盖列表/详情/新增/修改/确认/状态变更全部端点；
 * - 新建固定待确认（PENDING）；仅待确认记录可修改；
 * - 非手工来源必须填写来源业务标识；餐次如同时指定餐厅须属于该餐厅；
 * - 确认仅待确认记录且确认人不得为录入人；状态变更矩阵排除 PENDING→ACTIVE。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:employee-eligibility:list',
  query: 'gad:canteen:employee-eligibility:query',
  add: 'gad:canteen:employee-eligibility:add',
  edit: 'gad:canteen:employee-eligibility:edit',
  confirm: 'gad:canteen:employee-eligibility:confirm',
  status: 'gad:canteen:employee-eligibility:status'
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

// ---------------------------------------------------------------- 选项

const canteenOptions = ref<CanteenVO[]>([])
const mealPeriodOptions = ref<MealPeriodVO[]>([])
const ruleOptions = ref<EligibilityRuleVO[]>([])
const optionsLoading = ref(false)

async function loadCanteenOptions(): Promise<void> {
  if (companyKey.value === '') return
  try {
    const result = await listCanteens({ companyId: companyKey.value, pageNum: 1, pageSize: 200 })
    canteenOptions.value = result.rows
  } catch {
    canteenOptions.value = []
  }
}

async function loadMealPeriodOptions(): Promise<void> {
  if (companyKey.value === '') return
  try {
    const result = await listMealPeriods({ companyId: companyKey.value, pageNum: 1, pageSize: 200 })
    mealPeriodOptions.value = result.rows
  } catch {
    mealPeriodOptions.value = []
  }
}

async function loadRuleOptions(): Promise<void> {
  if (companyKey.value === '') return
  try {
    const result = await listEligibilityRules({ companyId: companyKey.value, pageNum: 1, pageSize: 200 })
    ruleOptions.value = result.rows
  } catch {
    ruleOptions.value = []
  }
}

function canteenLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = canteenOptions.value.find((item: CanteenVO) => item.id === id)
  return matched ? `${matched.canteenName}（${matched.canteenCode}）` : id
}

function mealPeriodLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = mealPeriodOptions.value.find((item: MealPeriodVO) => item.id === id)
  return matched ? `${matched.mealName}（${matched.mealCode}）` : id
}

function ruleLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = ruleOptions.value.find((item: EligibilityRuleVO) => item.id === id)
  return matched ? `${matched.ruleName}（${matched.ruleCode}）` : id
}

const queryMealPeriodOptions = computed<MealPeriodVO[]>(() => {
  if (query.canteenId === '') return mealPeriodOptions.value
  return mealPeriodOptions.value.filter((item: MealPeriodVO) => item.canteenId === query.canteenId)
})

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<EmployeeEligibilityVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  employeeId: '',
  canteenId: '',
  mealPeriodId: '',
  eligibilityStatus: '',
  sourceType: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const employeeId = query.employeeId.trim()
  if (employeeId !== '' && !/^[1-9]\d*$/.test(employeeId)) {
    ElMessage.warning('员工ID必须为正整数')
    return
  }
  const seq = ++listRequestSeq
  loading.value = true
  try {
    const result = await listEmployeeEligibilities({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      employeeId: employeeId || undefined,
      canteenId: query.canteenId || undefined,
      mealPeriodId: query.mealPeriodId || undefined,
      eligibilityStatus: query.eligibilityStatus || undefined,
      sourceType: query.sourceType || undefined,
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

function handleQueryCanteenChange(): void {
  if (query.mealPeriodId !== '') {
    const matched = mealPeriodOptions.value.find((item: MealPeriodVO) => item.id === query.mealPeriodId)
    if (matched && query.canteenId !== '' && matched.canteenId !== query.canteenId) {
      query.mealPeriodId = ''
    }
  }
}

function resetQuery(): void {
  query.employeeId = ''
  query.canteenId = ''
  query.mealPeriodId = ''
  query.eligibilityStatus = ''
  query.sourceType = ''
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

// ---------------------------------------------------------------- 新增 / 编辑

interface EmployeeEligibilityFormModel {
  employeeId: string
  employeeName: string
  departmentId: string
  departmentName: string
  eligibilityRuleId: string
  canteenId: string
  mealPeriodId: string
  validFrom: string
  validTo: string
  eligibilityStatus: string
  sourceType: string
  sourceReference: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const currentId = ref('')
const originalStatus = ref('')
const confirmedById = ref('')
const confirmedAtText = ref('')
const formRef = ref<FormInstance>()
let formRequestSeq = 0

const form = reactive<EmployeeEligibilityFormModel>({
  employeeId: '',
  employeeName: '',
  departmentId: '',
  departmentName: '',
  eligibilityRuleId: '',
  canteenId: '',
  mealPeriodId: '',
  validFrom: '',
  validTo: '',
  eligibilityStatus: 'PENDING',
  sourceType: 'MANUAL',
  sourceReference: '',
  changeReason: ''
})

const isEdit = computed(() => formMode.value === 'edit')
const formTitle = computed(() => (isEdit.value ? '编辑员工就餐资格' : '新增员工就餐资格'))
const sourceReferenceRequired = computed(() => form.sourceType !== 'MANUAL')

const formMealPeriodOptions = computed<MealPeriodVO[]>(() => {
  if (form.canteenId === '') return mealPeriodOptions.value
  const options = mealPeriodOptions.value.filter((item: MealPeriodVO) => item.canteenId === form.canteenId)
  if (form.mealPeriodId !== '') {
    const current = mealPeriodOptions.value.find((item: MealPeriodVO) => item.id === form.mealPeriodId)
    if (current && !options.some((item: MealPeriodVO) => item.id === current.id)) {
      options.unshift(current)
    }
  }
  return options
})

const formRuleOptions = computed<EligibilityRuleVO[]>(() => {
  const options = [...ruleOptions.value]
  if (form.eligibilityRuleId !== '') {
    const current = ruleOptions.value.find((item: EligibilityRuleVO) => item.id === form.eligibilityRuleId)
    if (current && !options.some((item: EligibilityRuleVO) => item.id === current.id)) {
      options.unshift(current)
    }
  }
  return options
})

const rules: FormRules = {
  employeeId: [
    { required: true, message: '请输入员工ID', trigger: 'blur' }
  ],
  employeeName: [
    { required: true, message: '请输入员工姓名', trigger: 'blur' },
    { max: 128, message: '员工姓名不能超过 128 个字符', trigger: 'blur' }
  ],
  departmentName: [{ max: 128, message: '部门名称不能超过 128 个字符', trigger: 'blur' }],
  validFrom: [{ required: true, message: '请选择资格开始日期', trigger: 'change' }],
  sourceReference: [{ max: 128, message: '来源业务标识不能超过 128 个字符', trigger: 'blur' }],
  changeReason: [{ max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    employeeId: '',
    employeeName: '',
    departmentId: '',
    departmentName: '',
    eligibilityRuleId: '',
    canteenId: '',
    mealPeriodId: '',
    validFrom: '',
    validTo: '',
    eligibilityStatus: 'PENDING',
    sourceType: 'MANUAL',
    sourceReference: '',
    changeReason: ''
  })
  originalStatus.value = ''
  confirmedById.value = ''
  confirmedAtText.value = ''
}

function handleFormCanteenChange(): void {
  if (form.mealPeriodId !== '') {
    const period = mealPeriodOptions.value.find((item: MealPeriodVO) => item.id === form.mealPeriodId)
    if (period && form.canteenId !== '' && period.canteenId !== form.canteenId) {
      form.mealPeriodId = ''
    }
  }
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增员工就餐资格权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  form.canteenId = query.canteenId
  formVisible.value = true
  formRequestSeq += 1
  formLoading.value = false
  await Promise.resolve()
  formRef.value?.clearValidate()
}

async function openEdit(row: EmployeeEligibilityVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑员工就餐资格权限')
    return
  }
  if (row.eligibilityStatus !== 'PENDING') {
    ElMessage.warning('仅待确认资格记录可修改')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = ++formRequestSeq
  formLoading.value = true
  try {
    const detail = await getEmployeeEligibility(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    if (detail.eligibilityStatus !== 'PENDING') {
      ElMessage.warning('仅待确认资格记录可修改')
      formVisible.value = false
      return
    }
    Object.assign(form, {
      employeeId: detail.employeeId ?? '',
      employeeName: detail.employeeName ?? '',
      departmentId: detail.departmentId ?? '',
      departmentName: detail.departmentName ?? '',
      eligibilityRuleId: detail.eligibilityRuleId ?? '',
      canteenId: detail.canteenId ?? '',
      mealPeriodId: detail.mealPeriodId ?? '',
      validFrom: detail.validFrom ?? '',
      validTo: detail.validTo ?? '',
      eligibilityStatus: detail.eligibilityStatus ?? 'PENDING',
      sourceType: detail.sourceType ?? 'MANUAL',
      sourceReference: detail.sourceReference ?? '',
      changeReason: ''
    })
    originalStatus.value = detail.eligibilityStatus ?? ''
    confirmedById.value = detail.confirmedBy ?? ''
    confirmedAtText.value = detail.confirmedAt ?? ''
    await Promise.resolve()
    formRef.value?.clearValidate()
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormClosed(): void {
  formRequestSeq += 1
  formLoading.value = false
  formSubmitting.value = false
}

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  const employeeId = form.employeeId.trim()
  const employeeName = form.employeeName.trim()
  if (employeeId === '' || employeeName === '') {
    ElMessage.warning('员工ID与员工姓名不能为空')
    return
  }
  if (!/^[1-9]\d*$/.test(employeeId)) {
    ElMessage.warning('员工ID必须为正整数')
    return
  }
  const departmentId = form.departmentId.trim()
  if (departmentId !== '' && !/^[1-9]\d*$/.test(departmentId)) {
    ElMessage.warning('部门ID必须为正整数')
    return
  }
  if (form.validFrom === '') {
    ElMessage.warning('请选择资格开始日期')
    return
  }
  if (form.validTo !== '' && form.validTo < form.validFrom) {
    ElMessage.warning('资格结束日期不能早于开始日期')
    return
  }
  const sourceType = form.sourceType || 'MANUAL'
  const sourceReference = form.sourceReference.trim()
  if (sourceType !== 'MANUAL' && sourceReference === '') {
    ElMessage.warning('非手工来源必须填写来源业务标识')
    return
  }
  const canteenId = form.canteenId.trim()
  const mealPeriodId = form.mealPeriodId.trim()
  if (canteenId !== '' && mealPeriodId !== '') {
    const period = mealPeriodOptions.value.find((item: MealPeriodVO) => item.id === mealPeriodId)
    if (period && period.canteenId !== canteenId) {
      ElMessage.warning('餐次不属于所选餐厅')
      return
    }
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      employeeId,
      employeeName,
      departmentId: departmentId === '' ? null : departmentId,
      departmentName: form.departmentName,
      eligibilityRuleId: form.eligibilityRuleId.trim() === '' ? null : form.eligibilityRuleId.trim(),
      canteenId: canteenId === '' ? null : canteenId,
      mealPeriodId: mealPeriodId === '' ? null : mealPeriodId,
      validFrom: form.validFrom,
      validTo: form.validTo,
      eligibilityStatus: 'PENDING',
      sourceType,
      sourceReference,
      changeReason: form.changeReason
    }
    if (isEdit.value) {
      await updateEmployeeEligibility(currentId.value, payload)
      ElMessage.success('员工就餐资格已更新')
    } else {
      await createEmployeeEligibility(payload)
      ElMessage.success('员工就餐资格已创建（待确认）')
    }
    formVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<EmployeeEligibilityVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: EmployeeEligibilityVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看员工就餐资格详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  const seq = ++detailRequestSeq
  detailLoading.value = true
  try {
    const result = await getEmployeeEligibility(row.id, companyKey.value)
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

function handleDetailClosed(): void {
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
}

// ---------------------------------------------------------------- 确认

const confirmVisible = ref(false)
const confirmSubmitting = ref(false)
const confirmRow = ref<EmployeeEligibilityVO | null>(null)
const confirmReason = ref('')

function openConfirm(row: EmployeeEligibilityVO): void {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认员工就餐资格的权限')
    return
  }
  if (row.eligibilityStatus !== 'PENDING') {
    ElMessage.warning('仅待确认资格记录可确认')
    return
  }
  confirmRow.value = row
  confirmReason.value = ''
  confirmVisible.value = true
}

function handleConfirmClosed(): void {
  confirmSubmitting.value = false
  confirmRow.value = null
  confirmReason.value = ''
}

async function submitConfirm(): Promise<void> {
  if (confirmSubmitting.value) return
  const row = confirmRow.value
  if (row === null) return
  const reason = confirmReason.value.trim()
  if (reason.length > 1000) {
    ElMessage.warning('确认原因不能超过 1000 个字符')
    return
  }
  confirmSubmitting.value = true
  try {
    await confirmEmployeeEligibility(row.id, companyKey.value, reason === '' ? undefined : { reason })
    ElMessage.success('员工就餐资格已确认')
    confirmVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    confirmSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 状态变更

const NEXT_STATUS_MAP: Record<string, string[]> = {
  PENDING: ['REVOKED'],
  ACTIVE: ['SUSPENDED', 'EXPIRED', 'REVOKED'],
  SUSPENDED: ['ACTIVE', 'EXPIRED', 'REVOKED'],
  EXPIRED: [],
  REVOKED: []
}

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusRow = ref<EmployeeEligibilityVO | null>(null)
const statusTarget = ref('')
const statusReason = ref('')

const statusTargetOptions = computed(() => {
  const current = statusRow.value?.eligibilityStatus ?? ''
  const allowed = NEXT_STATUS_MAP[current] ?? []
  return ELIGIBILITY_STATUS_OPTIONS.filter((item: { value: string; label: string }) => allowed.includes(item.value))
})

function openStatus(row: EmployeeEligibilityVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更员工就餐资格状态的权限')
    return
  }
  const allowed = NEXT_STATUS_MAP[row.eligibilityStatus] ?? []
  if (allowed.length === 0) {
    ElMessage.warning('当前资格状态为终态，不允许再变更')
    return
  }
  statusRow.value = row
  statusTarget.value = allowed[0] ?? ''
  statusReason.value = ''
  statusVisible.value = true
}

function handleStatusClosed(): void {
  statusSubmitting.value = false
  statusRow.value = null
  statusTarget.value = ''
  statusReason.value = ''
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const row = statusRow.value
  if (row === null) return
  if (statusTarget.value === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (statusReason.value.trim().length > 1000) {
    ElMessage.warning('变更原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeEmployeeEligibilityStatus(row.id, companyKey.value, statusTarget.value, statusReason.value.trim() || undefined)
    ElMessage.success(`员工就餐资格状态已变更为${eligibilityStatusLabel(statusTarget.value)}`)
    statusVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换 / 初始化

async function initialize(): Promise<void> {
  optionsLoading.value = true
  try {
    await Promise.all([loadCanteenOptions(), loadMealPeriodOptions(), loadRuleOptions()])
  } finally {
    optionsLoading.value = false
  }
  await getList()
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formVisible.value = false
  detailVisible.value = false
  confirmVisible.value = false
  statusVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  formRequestSeq += 1
  formLoading.value = false
  rows.value = []
  total.value = 0
  canteenOptions.value = []
  mealPeriodOptions.value = []
  ruleOptions.value = []
  query.pageNum = 1
  query.employeeId = ''
  query.canteenId = ''
  query.mealPeriodId = ''
  query.eligibilityStatus = ''
  query.sourceType = ''
  query.keyword = ''
  if (value !== '') {
    void initialize()
  }
})

onMounted(() => {
  if (companyKey.value !== '') {
    void initialize()
  }
})
</script>

<template>
  <div class="eligibility-page app-container">

    <template>
      <el-card shadow="never" class="eligibility-page__filter">
        <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="员工">
            <GadRefInput v-model="query.employeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择员工" style="width: 120px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item label="适用餐厅">
            <el-select v-model="query.canteenId" clearable filterable placeholder="全部" style="width: 170px" @change="handleQueryCanteenChange">
              <el-option v-for="item in canteenOptions" :key="item.id" :label="`${item.canteenName}（${item.canteenCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="餐次">
            <el-select v-model="query.mealPeriodId" clearable filterable placeholder="全部" style="width: 140px">
              <el-option v-for="item in queryMealPeriodOptions" :key="item.id" :label="`${item.mealName}（${item.mealCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="资格状态">
            <el-select v-model="query.eligibilityStatus" clearable placeholder="全部" style="width: 115px">
              <el-option v-for="item in ELIGIBILITY_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="来源类型">
            <el-select v-model="query.sourceType" clearable placeholder="全部" style="width: 115px">
              <el-option v-for="item in ELIGIBILITY_SOURCE_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="关键字">
            <el-input v-model="query.keyword" clearable maxlength="128" placeholder="姓名/来源标识" style="width: 160px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
            <el-button @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never">
        <template #header>
          <div class="eligibility-page__toolbar">
            <span class="eligibility-page__title">员工就餐资格</span>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">新增资格</el-button>
          </div>
        </template>

        <el-table v-loading="loading || optionsLoading" :data="rows" border stripe row-key="id" empty-text="暂无员工就餐资格数据">
          <el-table-column label="员工" prop="employeeId" width="90" align="center"><template #default="{ row }"><GadRefLabel kind="employee" :value="row.employeeId" :company-id="companyKey" /></template></el-table-column>
          <el-table-column label="员工姓名" prop="employeeName" min-width="105" show-overflow-tooltip />
          <el-table-column label="部门" min-width="130" show-overflow-tooltip>
            <template #default="{ row }"><template v-if="row.departmentName">{{ row.departmentName }}</template><GadRefLabel v-else kind="department" :value="row.departmentId" :company-id="companyKey" /></template>
          </el-table-column>
          <el-table-column label="资格规则" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ ruleLabel(row.eligibilityRuleId) }}</template>
          </el-table-column>
          <el-table-column label="适用餐厅" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ canteenLabel(row.canteenId) }}</template>
          </el-table-column>
          <el-table-column label="适用餐次" min-width="120" show-overflow-tooltip>
            <template #default="{ row }">{{ mealPeriodLabel(row.mealPeriodId) }}</template>
          </el-table-column>
          <el-table-column label="有效期" width="185" align="center">
            <template #default="{ row }">{{ row.validFrom || '—' }} ~ {{ row.validTo || '长期' }}</template>
          </el-table-column>
          <el-table-column label="资格状态" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="eligibilityStatusTagType(row.eligibilityStatus)" size="small">{{ eligibilityStatusLabel(row.eligibilityStatus) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="来源" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">
              {{ eligibilitySourceTypeLabel(row.sourceType) }}{{ row.sourceReference ? `：${row.sourceReference}` : '' }}
            </template>
          </el-table-column>
          <el-table-column label="创建时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="290" fixed="right">
            <template #default="{ row }">
              <el-button v-if="hasPermission(PERM.query)" link type="primary" size="small" @click="openDetail(row)">详情</el-button>
              <el-button
                v-if="hasPermission(PERM.edit)"
                link
                type="primary"
                size="small"
                :disabled="row.eligibilityStatus !== 'PENDING'"
                @click="openEdit(row)"
              >编辑</el-button>
              <el-button
                v-if="hasPermission(PERM.confirm) && row.eligibilityStatus === 'PENDING'"
                link
                type="success"
                size="small"
                @click="openConfirm(row)"
              >确认</el-button>
              <el-button
                v-if="hasPermission(PERM.status)"
                link
                type="primary"
                size="small"
                :disabled="(NEXT_STATUS_MAP[row.eligibilityStatus] ?? []).length === 0"
                @click="openStatus(row)"
              >状态变更</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="eligibility-page__pagination"
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </el-card>
    </template>

    <el-drawer v-model="formVisible" :title="formTitle" size="660px" append-to-body :close-on-click-modal="false" @closed="handleFormClosed">
      <div v-loading="formLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="eligibility-page__form-alert"
          title="新建就餐资格固定为待确认（PENDING）；仅待确认记录可修改；非手工来源必须填写来源业务标识；同时指定餐厅与餐次时餐次必须属于所选餐厅。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="125px">
          <el-form-item label="员工" prop="employeeId">
            <GadRefInput v-model="form.employeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择员工" style="width: 240px" />
          </el-form-item>
          <el-form-item label="员工姓名" prop="employeeName">
            <el-input v-model="form.employeeName" maxlength="128" placeholder="请输入员工姓名" />
          </el-form-item>
          <el-form-item label="部门">
            <GadRefInput v-model="form.departmentId" kind="department" :company-id="companyKey" clearable placeholder="请选择部门" style="width: 240px" />
          </el-form-item>
          <el-form-item label="部门名称" prop="departmentName">
            <el-input v-model="form.departmentName" maxlength="128" placeholder="选填" />
          </el-form-item>
          <el-form-item label="资格规则">
            <el-select v-model="form.eligibilityRuleId" clearable filterable placeholder="选填" style="width: 100%">
              <el-option v-for="item in formRuleOptions" :key="item.id" :label="`${item.ruleName}（${item.ruleCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="适用餐厅">
            <el-select v-model="form.canteenId" clearable filterable placeholder="选填，不限餐厅" style="width: 100%" @change="handleFormCanteenChange">
              <el-option v-for="item in canteenOptions" :key="item.id" :label="`${item.canteenName}（${item.canteenCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="适用餐次">
            <el-select v-model="form.mealPeriodId" clearable filterable placeholder="选填，不限餐次" style="width: 100%">
              <el-option v-for="item in formMealPeriodOptions" :key="item.id" :label="`${item.mealName}（${item.mealCode}）`" :value="item.id" />
            </el-select>
            <p v-if="form.canteenId !== ''" class="eligibility-page__hint">已限定餐厅时，餐次仅可选择该餐厅下的餐次。</p>
          </el-form-item>
          <el-form-item label="资格开始日期" prop="validFrom">
            <el-date-picker v-model="form.validFrom" type="date" value-format="YYYY-MM-DD" placeholder="请选择" style="width: 220px" />
          </el-form-item>
          <el-form-item label="资格结束日期">
            <el-date-picker v-model="form.validTo" type="date" value-format="YYYY-MM-DD" placeholder="选填，不填则长期有效" style="width: 220px" />
            <p class="eligibility-page__hint">如填写则不能早于开始日期。</p>
          </el-form-item>
          <el-form-item label="来源类型">
            <el-select v-model="form.sourceType" style="width: 220px">
              <el-option v-for="item in ELIGIBILITY_SOURCE_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="来源业务标识" prop="sourceReference" :required="sourceReferenceRequired">
            <el-input v-model="form.sourceReference" maxlength="128" :placeholder="sourceReferenceRequired ? '必填，请输入来源业务标识' : '选填'" />
            <p v-if="sourceReferenceRequired" class="eligibility-page__hint">来源类型非手工录入时，来源业务标识必填。</p>
          </el-form-item>
          <el-form-item v-if="!isEdit" label="资格状态">
            <el-tag type="warning" size="small">待确认</el-tag>
            <p class="eligibility-page__hint">新建就餐资格固定为待确认，后续请通过「确认」或「状态变更」维护。</p>
          </el-form-item>
          <el-form-item v-else label="当前状态">
            <el-tag :type="eligibilityStatusTagType(originalStatus)" size="small">{{ eligibilityStatusLabel(originalStatus) }}</el-tag>
            <span v-if="confirmedById" class="eligibility-page__confirmed">确认人 <GadRefLabel kind="person" :value="confirmedById" :company-id="companyKey" />，确认时间 {{ formatDateTime(confirmedAtText) }}</span>
            <span v-else class="eligibility-page__confirmed">尚未确认</span>
          </el-form-item>
          <el-form-item label="变更原因" prop="changeReason">
            <el-input v-model="form.changeReason" type="textarea" :rows="2" maxlength="1000" show-word-limit placeholder="选填" />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" :disabled="formLoading" @click="submitForm">保存</el-button>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="员工就餐资格详情" size="640px" append-to-body @closed="handleDetailClosed">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail !== null" :column="2" border size="small">
          <el-descriptions-item label="员工"><GadRefLabel kind="employee" :value="detail.employeeId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="员工姓名">{{ detail.employeeName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="部门"><GadRefLabel kind="department" :value="detail.departmentId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="部门名称">{{ detail.departmentName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="资格规则" :span="2">{{ ruleLabel(detail.eligibilityRuleId) }}</el-descriptions-item>
          <el-descriptions-item label="适用餐厅">{{ canteenLabel(detail.canteenId) }}</el-descriptions-item>
          <el-descriptions-item label="适用餐次">{{ mealPeriodLabel(detail.mealPeriodId) }}</el-descriptions-item>
          <el-descriptions-item label="资格开始日期">{{ detail.validFrom || '—' }}</el-descriptions-item>
          <el-descriptions-item label="资格结束日期">{{ detail.validTo || '长期' }}</el-descriptions-item>
          <el-descriptions-item label="资格状态">
            <el-tag :type="eligibilityStatusTagType(detail.eligibilityStatus)" size="small">{{ eligibilityStatusLabel(detail.eligibilityStatus) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="来源类型">{{ eligibilitySourceTypeLabel(detail.sourceType) }}</el-descriptions-item>
          <el-descriptions-item label="来源业务标识" :span="2">{{ detail.sourceReference || '—' }}</el-descriptions-item>
          <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
          <el-descriptions-item label="录入人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情数据" />
      </div>
    </el-drawer>

    <el-dialog v-model="confirmVisible" title="确认员工就餐资格" width="480px" append-to-body :close-on-click-modal="false" @closed="handleConfirmClosed">
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="eligibility-page__form-alert"
        title="仅待确认记录可确认；确认人不得为该记录的录入人；确认后资格状态变更为生效。"
      />
      <el-form label-width="100px">
        <el-form-item label="员工">
          <span v-if="confirmRow?.employeeName">{{ confirmRow.employeeName }}</span>
          <GadRefLabel v-else kind="employee" :value="confirmRow?.employeeId" :company-id="companyKey" />
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="eligibilityStatusTagType(confirmRow?.eligibilityStatus)" size="small">{{ eligibilityStatusLabel(confirmRow?.eligibilityStatus) }}</el-tag>
        </el-form-item>
        <el-form-item label="确认原因">
          <el-input v-model="confirmReason" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="选填，默认“确认员工就餐资格”" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="confirmVisible = false">取消</el-button>
        <el-button type="primary" :loading="confirmSubmitting" @click="submitConfirm">确认资格</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="statusVisible" title="员工就餐资格状态变更" width="480px" append-to-body :close-on-click-modal="false" @closed="handleStatusClosed">
      <el-form label-width="100px">
        <el-form-item label="员工">
          <span v-if="statusRow?.employeeName">{{ statusRow.employeeName }}</span>
          <GadRefLabel v-else kind="employee" :value="statusRow?.employeeId" :company-id="companyKey" />
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="eligibilityStatusTagType(statusRow?.eligibilityStatus)" size="small">{{ eligibilityStatusLabel(statusRow?.eligibilityStatus) }}</el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusTarget" style="width: 100%">
            <el-option v-for="item in statusTargetOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
          <p v-if="statusRow?.eligibilityStatus === 'PENDING'" class="eligibility-page__hint">待确认记录不可通过状态变更直接生效，请使用「确认」操作。</p>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input v-model="statusReason" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="选填，默认“状态变更”" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确认变更</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.eligibility-page__alert {
  margin-bottom: 12px;
}

.eligibility-page__filter {
  margin-bottom: 12px;
}

.eligibility-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.eligibility-page__title {
  font-size: 15px;
  font-weight: 600;
}

.eligibility-page__pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.eligibility-page__hint {
  margin: 4px 0 0;
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.eligibility-page__form-alert {
  margin-bottom: 16px;
}

.eligibility-page__confirmed {
  margin-left: 12px;
  color: #606266;
  font-size: 13px;
}
</style>
