<script setup name="GadCanteenEligibilityRule" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeEligibilityRuleStatus,
  createEligibilityRule,
  getEligibilityRule,
  listEligibilityRules,
  updateEligibilityRule
} from '@/api/gad/canteen/eligibility-rule'
import { listCanteens } from '@/api/gad/canteen/canteen'
import { listMealPeriods } from '@/api/gad/canteen/meal-period'
import {
  ELIGIBILITY_RULE_CREATE_STATUS_OPTIONS,
  ELIGIBILITY_RULE_STATUS_OPTIONS,
  eligibilityRuleStatusLabel,
  eligibilityRuleStatusTagType,
  type EligibilityRuleVO
} from '@/types/gad/canteen/eligibility-rule'
import type { CanteenVO } from '@/types/gad/canteen/canteen'
import type { MealPeriodVO } from '@/types/gad/canteen/meal-period'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07.9 员工就餐资格规则（菜单组件 gad/canteen/base/eligibility-rule/index）。
 *
 * - 覆盖列表/详情/新增/修改/状态变更全部端点；
 * - 规则编码不可变；启用中的规则不允许修改，需先停用；
 * - 新建状态仅支持草稿/启用（缺省启用）；餐次如同时指定餐厅须属于该餐厅；
 * - 状态矩阵：草稿→启用/停用，启用↔停用。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:eligibility-rule:list',
  query: 'gad:canteen:eligibility-rule:query',
  add: 'gad:canteen:eligibility-rule:add',
  edit: 'gad:canteen:eligibility-rule:edit',
  status: 'gad:canteen:eligibility-rule:status'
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

const queryMealPeriodOptions = computed<MealPeriodVO[]>(() => {
  if (query.canteenId === '') return mealPeriodOptions.value
  return mealPeriodOptions.value.filter((item: MealPeriodVO) => item.canteenId === query.canteenId)
})

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<EligibilityRuleVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  status: '',
  canteenId: '',
  mealPeriodId: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = ++listRequestSeq
  loading.value = true
  try {
    const result = await listEligibilityRules({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      status: query.status || undefined,
      canteenId: query.canteenId || undefined,
      mealPeriodId: query.mealPeriodId || undefined,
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
  query.status = ''
  query.canteenId = ''
  query.mealPeriodId = ''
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

interface EligibilityRuleFormModel {
  ruleCode: string
  ruleName: string
  employeeType: string
  departmentId: string
  canteenId: string
  mealPeriodId: string
  dailyLimit: number | undefined
  effectiveFrom: string
  effectiveTo: string
  status: string
  remark: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const currentId = ref('')
const originalStatus = ref('')
const formRef = ref<FormInstance>()
let formRequestSeq = 0

const form = reactive<EligibilityRuleFormModel>({
  ruleCode: '',
  ruleName: '',
  employeeType: '',
  departmentId: '',
  canteenId: '',
  mealPeriodId: '',
  dailyLimit: undefined,
  effectiveFrom: '',
  effectiveTo: '',
  status: 'ACTIVE',
  remark: '',
  changeReason: ''
})

const isEdit = computed(() => formMode.value === 'edit')
const formTitle = computed(() => (isEdit.value ? '编辑资格规则' : '新增资格规则'))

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

const rules: FormRules = {
  ruleCode: [
    { required: true, message: '请输入资格规则编码', trigger: 'blur' },
    { max: 64, message: '资格规则编码不能超过 64 个字符', trigger: 'blur' }
  ],
  ruleName: [
    { required: true, message: '请输入资格规则名称', trigger: 'blur' },
    { max: 128, message: '资格规则名称不能超过 128 个字符', trigger: 'blur' }
  ],
  employeeType: [{ max: 32, message: '适用员工类型不能超过 32 个字符', trigger: 'blur' }],
  effectiveFrom: [{ required: true, message: '请选择生效日期', trigger: 'change' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }],
  changeReason: [{ max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    ruleCode: '',
    ruleName: '',
    employeeType: '',
    departmentId: '',
    canteenId: '',
    mealPeriodId: '',
    dailyLimit: undefined,
    effectiveFrom: '',
    effectiveTo: '',
    status: 'ACTIVE',
    remark: '',
    changeReason: ''
  })
  originalStatus.value = ''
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
    ElMessage.warning('当前用户没有新增资格规则权限')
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

async function openEdit(row: EligibilityRuleVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑资格规则权限')
    return
  }
  if (row.status === 'ACTIVE') {
    ElMessage.warning('启用中的资格规则不允许修改，请先停用')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = ++formRequestSeq
  formLoading.value = true
  try {
    const detail = await getEligibilityRule(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    if (detail.status === 'ACTIVE') {
      ElMessage.warning('启用中的资格规则不允许修改，请先停用')
      formVisible.value = false
      return
    }
    Object.assign(form, {
      ruleCode: detail.ruleCode ?? '',
      ruleName: detail.ruleName ?? '',
      employeeType: detail.employeeType ?? '',
      departmentId: detail.departmentId ?? '',
      canteenId: detail.canteenId ?? '',
      mealPeriodId: detail.mealPeriodId ?? '',
      dailyLimit: detail.dailyLimit === null || detail.dailyLimit === undefined ? undefined : Number(detail.dailyLimit),
      effectiveFrom: detail.effectiveFrom ?? '',
      effectiveTo: detail.effectiveTo ?? '',
      status: detail.status ?? '',
      remark: detail.remark ?? '',
      changeReason: ''
    })
    originalStatus.value = detail.status ?? ''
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
  const ruleCode = form.ruleCode.trim()
  const ruleName = form.ruleName.trim()
  if (ruleCode === '' || ruleName === '') {
    ElMessage.warning('资格规则编码与名称不能为空')
    return
  }
  if (form.effectiveFrom === '') {
    ElMessage.warning('请选择生效日期')
    return
  }
  if (form.effectiveTo !== '' && form.effectiveTo < form.effectiveFrom) {
    ElMessage.warning('失效日期不能早于生效日期')
    return
  }
  const departmentId = form.departmentId.trim()
  if (departmentId !== '' && !/^[1-9]\d*$/.test(departmentId)) {
    ElMessage.warning('适用部门ID必须为正整数')
    return
  }
  if (form.dailyLimit !== undefined && form.dailyLimit !== null) {
    if (!Number.isInteger(form.dailyLimit) || form.dailyLimit < 0) {
      ElMessage.warning('每日就餐次数上限必须为非负整数')
      return
    }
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
      ruleCode,
      ruleName,
      employeeType: form.employeeType,
      departmentId: departmentId === '' ? null : departmentId,
      mealPeriodId: mealPeriodId === '' ? null : mealPeriodId,
      canteenId: canteenId === '' ? null : canteenId,
      dailyLimit: form.dailyLimit ?? null,
      effectiveFrom: form.effectiveFrom,
      effectiveTo: form.effectiveTo,
      status: isEdit.value ? originalStatus.value : form.status,
      remark: form.remark,
      changeReason: form.changeReason
    }
    if (isEdit.value) {
      await updateEligibilityRule(currentId.value, payload)
      ElMessage.success('资格规则已更新')
    } else {
      await createEligibilityRule(payload)
      ElMessage.success('资格规则已创建')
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
const detail = ref<EligibilityRuleVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: EligibilityRuleVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资格规则详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  const seq = ++detailRequestSeq
  detailLoading.value = true
  try {
    const result = await getEligibilityRule(row.id, companyKey.value)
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

// ---------------------------------------------------------------- 状态变更

const NEXT_STATUS_MAP: Record<string, string[]> = {
  DRAFT: ['ACTIVE', 'INACTIVE'],
  ACTIVE: ['INACTIVE'],
  INACTIVE: ['ACTIVE']
}

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusRow = ref<EligibilityRuleVO | null>(null)
const statusTarget = ref('')
const statusReason = ref('')

const statusTargetOptions = computed(() => {
  const current = statusRow.value?.status ?? ''
  const allowed = NEXT_STATUS_MAP[current] ?? []
  return ELIGIBILITY_RULE_STATUS_OPTIONS.filter((item: { value: string; label: string }) => allowed.includes(item.value))
})

function openStatus(row: EligibilityRuleVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更资格规则状态的权限')
    return
  }
  const allowed = NEXT_STATUS_MAP[row.status] ?? []
  if (allowed.length === 0) {
    ElMessage.warning('当前状态不允许变更')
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
    await changeEligibilityRuleStatus(row.id, companyKey.value, statusTarget.value, statusReason.value.trim() || undefined)
    ElMessage.success(`资格规则状态已变更为${eligibilityRuleStatusLabel(statusTarget.value)}`)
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
    await Promise.all([loadCanteenOptions(), loadMealPeriodOptions()])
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
  query.pageNum = 1
  query.status = ''
  query.canteenId = ''
  query.mealPeriodId = ''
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
  <div class="eligibility-rule-page app-container">

    <template>
      <el-card shadow="never" class="eligibility-rule-page__filter">
        <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="状态">
            <el-select v-model="query.status" clearable placeholder="全部" style="width: 115px">
              <el-option v-for="item in ELIGIBILITY_RULE_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="适用餐厅">
            <el-select v-model="query.canteenId" clearable filterable placeholder="全部" style="width: 180px" @change="handleQueryCanteenChange">
              <el-option v-for="item in canteenOptions" :key="item.id" :label="`${item.canteenName}（${item.canteenCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="适用餐次">
            <el-select v-model="query.mealPeriodId" clearable filterable placeholder="全部" style="width: 150px">
              <el-option v-for="item in queryMealPeriodOptions" :key="item.id" :label="`${item.mealName}（${item.mealCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="关键字">
            <el-input v-model="query.keyword" clearable maxlength="128" placeholder="编码/名称" style="width: 170px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
            <el-button @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never">
        <template #header>
          <div class="eligibility-rule-page__toolbar">
            <span class="eligibility-rule-page__title">员工就餐资格规则</span>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">新增规则</el-button>
          </div>
        </template>

        <el-table v-loading="loading || optionsLoading" :data="rows" border stripe row-key="id" empty-text="暂无资格规则数据">
          <el-table-column label="规则编码" prop="ruleCode" min-width="130" show-overflow-tooltip />
          <el-table-column label="规则名称" prop="ruleName" min-width="150" show-overflow-tooltip />
          <el-table-column label="适用员工类型" prop="employeeType" width="115" show-overflow-tooltip>
            <template #default="{ row }">{{ row.employeeType || '不限' }}</template>
          </el-table-column>
          <el-table-column label="适用部门" width="105" align="center">
            <template #default="{ row }"><GadRefLabel kind="department" :value="row.departmentId" :company-id="companyKey" empty-text="不限" /></template>
          </el-table-column>
          <el-table-column label="适用餐厅" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ canteenLabel(row.canteenId) }}</template>
          </el-table-column>
          <el-table-column label="适用餐次" min-width="130" show-overflow-tooltip>
            <template #default="{ row }">{{ mealPeriodLabel(row.mealPeriodId) }}</template>
          </el-table-column>
          <el-table-column label="每日次数上限" width="110" align="right">
            <template #default="{ row }">{{ row.dailyLimit ?? '不限' }}</template>
          </el-table-column>
          <el-table-column label="生效期" width="185" align="center">
            <template #default="{ row }">{{ row.effectiveFrom || '—' }} ~ {{ row.effectiveTo || '长期' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="85" align="center">
            <template #default="{ row }">
              <el-tag :type="eligibilityRuleStatusTagType(row.status)" size="small">{{ eligibilityRuleStatusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="创建时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="230" fixed="right">
            <template #default="{ row }">
              <el-button v-if="hasPermission(PERM.query)" link type="primary" size="small" @click="openDetail(row)">详情</el-button>
              <el-button
                v-if="hasPermission(PERM.edit)"
                link
                type="primary"
                size="small"
                :disabled="row.status === 'ACTIVE'"
                @click="openEdit(row)"
              >编辑</el-button>
              <el-button v-if="hasPermission(PERM.status)" link type="primary" size="small" @click="openStatus(row)">状态变更</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="eligibility-rule-page__pagination"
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
          class="eligibility-rule-page__form-alert"
          title="规则编码创建后不可修改；启用中的规则不允许修改，请先停用；新建状态仅支持草稿/启用；同时指定餐厅与餐次时，餐次必须属于所选餐厅。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="规则编码" prop="ruleCode">
            <el-input v-model="form.ruleCode" :disabled="isEdit" maxlength="64" placeholder="如 RULE_EMPLOYEE_001" />
          </el-form-item>
          <el-form-item label="规则名称" prop="ruleName">
            <el-input v-model="form.ruleName" maxlength="128" placeholder="请输入规则名称" />
          </el-form-item>
          <el-form-item label="适用员工类型" prop="employeeType">
            <el-input v-model="form.employeeType" maxlength="32" placeholder="选填，如 REGULAR" style="width: 240px" />
          </el-form-item>
          <el-form-item label="适用部门">
            <GadRefInput v-model="form.departmentId" kind="department" :company-id="companyKey" clearable placeholder="请选择适用部门" style="width: 240px" />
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
            <p v-if="form.canteenId !== ''" class="eligibility-rule-page__hint">已限定餐厅时，餐次仅可选择该餐厅下的餐次。</p>
          </el-form-item>
          <el-form-item label="每日就餐次数上限">
            <el-input-number v-model="form.dailyLimit" :min="0" :precision="0" controls-position="right" style="width: 200px" />
            <p class="eligibility-rule-page__hint">非负整数，选填，不填则不限。</p>
          </el-form-item>
          <el-form-item label="生效日期" prop="effectiveFrom">
            <el-date-picker v-model="form.effectiveFrom" type="date" value-format="YYYY-MM-DD" placeholder="请选择" style="width: 220px" />
          </el-form-item>
          <el-form-item label="失效日期">
            <el-date-picker v-model="form.effectiveTo" type="date" value-format="YYYY-MM-DD" placeholder="选填，不填则长期有效" style="width: 220px" />
            <p class="eligibility-rule-page__hint">如填写则不能早于生效日期。</p>
          </el-form-item>
          <el-form-item v-if="!isEdit" label="初始状态">
            <el-select v-model="form.status" style="width: 220px">
              <el-option v-for="item in ELIGIBILITY_RULE_CREATE_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
            <p class="eligibility-rule-page__hint">新建仅支持草稿或启用，缺省启用；启用后不可修改，需先通过状态变更停用。</p>
          </el-form-item>
          <el-form-item v-else label="当前状态">
            <el-tag :type="eligibilityRuleStatusTagType(originalStatus)" size="small">{{ eligibilityRuleStatusLabel(originalStatus) }}</el-tag>
            <p class="eligibility-rule-page__hint">状态请通过「状态变更」维护。</p>
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="1000" show-word-limit placeholder="选填" />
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

    <el-drawer v-model="detailVisible" title="资格规则详情" size="620px" append-to-body @closed="handleDetailClosed">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail !== null" :column="2" border size="small">
          <el-descriptions-item label="规则编码">{{ detail.ruleCode }}</el-descriptions-item>
          <el-descriptions-item label="规则名称">{{ detail.ruleName }}</el-descriptions-item>
          <el-descriptions-item label="适用员工类型">{{ detail.employeeType || '不限' }}</el-descriptions-item>
          <el-descriptions-item label="适用部门"><GadRefLabel kind="department" :value="detail.departmentId" :company-id="companyKey" empty-text="不限" /></el-descriptions-item>
          <el-descriptions-item label="适用餐厅">{{ canteenLabel(detail.canteenId) }}</el-descriptions-item>
          <el-descriptions-item label="适用餐次">{{ mealPeriodLabel(detail.mealPeriodId) }}</el-descriptions-item>
          <el-descriptions-item label="每日就餐次数上限">{{ detail.dailyLimit ?? '不限' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="eligibilityRuleStatusTagType(detail.status)" size="small">{{ eligibilityRuleStatusLabel(detail.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="生效日期">{{ detail.effectiveFrom || '—' }}</el-descriptions-item>
          <el-descriptions-item label="失效日期">{{ detail.effectiveTo || '长期' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情数据" />
      </div>
    </el-drawer>

    <el-dialog v-model="statusVisible" title="资格规则状态变更" width="460px" append-to-body :close-on-click-modal="false" @closed="handleStatusClosed">
      <el-form label-width="100px">
        <el-form-item label="规则">
          <span>{{ statusRow?.ruleName || statusRow?.ruleCode || '—' }}</span>
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="eligibilityRuleStatusTagType(statusRow?.status)" size="small">{{ eligibilityRuleStatusLabel(statusRow?.status) }}</el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusTarget" style="width: 100%">
            <el-option v-for="item in statusTargetOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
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
.eligibility-rule-page__alert {
  margin-bottom: 12px;
}

.eligibility-rule-page__filter {
  margin-bottom: 12px;
}

.eligibility-rule-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.eligibility-rule-page__title {
  font-size: 15px;
  font-weight: 600;
}

.eligibility-rule-page__pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.eligibility-rule-page__hint {
  margin: 4px 0 0;
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.eligibility-rule-page__form-alert {
  margin-bottom: 16px;
}
</style>
