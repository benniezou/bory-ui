<script setup name="GadCanteenSubsidyRule" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeCanteenSubsidyRuleStatus,
  createCanteenSubsidyRule,
  getCanteenSubsidyRule,
  listCanteenSubsidyRules,
  updateCanteenSubsidyRule
} from '@/api/gad/canteen/meal/subsidy-rule'
import {
  CANTEEN_SUBSIDY_METHOD_OPTIONS,
  CANTEEN_SUBSIDY_RULE_STATUS_OPTIONS,
  subsidyMethodLabel,
  subsidyRuleStatusLabel,
  subsidyRuleStatusTagType,
  subsidyRuleStatusTransitions,
  type CanteenSubsidyMethod,
  type CanteenSubsidyRuleStatus,
  type CanteenSubsidyRuleVO
} from '@/types/gad/canteen/meal/subsidy-rule'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07 员工餐厅补贴标准页（菜单组件 gad/canteen/meal/subsidy-rule/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:subsidy-rule:list',
  query: 'gad:canteen:subsidy-rule:query',
  add: 'gad:canteen:subsidy-rule:add',
  edit: 'gad:canteen:subsidy-rule:edit',
  status: 'gad:canteen:subsidy-rule:status'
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

function isNumericId(value: string): boolean {
  return /^\d+$/.test(value)
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CanteenSubsidyRuleVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  employeeType: '',
  subsidyMethod: '',
  status: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCanteenSubsidyRules({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      employeeType: query.employeeType.trim() || undefined,
      subsidyMethod: query.subsidyMethod || undefined,
      status: query.status || undefined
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
  query.keyword = ''
  query.employeeType = ''
  query.subsidyMethod = ''
  query.status = ''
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
const detailId = ref('')
const detail = ref<CanteenSubsidyRuleVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCanteenSubsidyRule(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    detail.value = null
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: CanteenSubsidyRuleVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看补贴标准详情的权限')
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
  }
}

// ---------------------------------------------------------------- 新建 / 编辑

interface RuleFormModel {
  subsidyCode: string
  subsidyName: string
  employeeType: string
  departmentId: string
  mealPeriodId: string
  subsidyMethod: CanteenSubsidyMethod
  subsidyAmount: number | undefined
  subsidyRate: number | undefined
  maxSubsidyAmount: number | undefined
  currencyCode: string
  effectiveFrom: string
  effectiveTo: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref('')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<RuleFormModel>({
  subsidyCode: '',
  subsidyName: '',
  employeeType: '',
  departmentId: '',
  mealPeriodId: '',
  subsidyMethod: 'FIXED_AMOUNT',
  subsidyAmount: undefined,
  subsidyRate: undefined,
  maxSubsidyAmount: undefined,
  currencyCode: 'CNY',
  effectiveFrom: '',
  effectiveTo: '',
  changeReason: ''
})

const rules = reactive<FormRules>({
  subsidyCode: [
    { required: true, message: '请输入补贴标准编码', trigger: 'blur' },
    { max: 64, message: '编码长度不能超过 64 个字符', trigger: 'blur' }
  ],
  subsidyName: [
    { required: true, message: '请输入补贴标准名称', trigger: 'blur' },
    { max: 128, message: '名称长度不能超过 128 个字符', trigger: 'blur' }
  ],
  employeeType: [{ max: 32, message: '员工类型长度不能超过 32 个字符', trigger: 'blur' }],
  subsidyMethod: [{ required: true, message: '请选择补贴方式', trigger: 'change' }],
  subsidyAmount: [
    {
      validator: (_rule, value, callback) => {
        if (form.subsidyMethod !== 'FIXED_AMOUNT') {
          callback()
          return
        }
        if (value === undefined || value === null) {
          callback(new Error('固定金额补贴必须填写补贴金额'))
          return
        }
        if (Number(value) < 0) {
          callback(new Error('补贴金额不能为负数'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  subsidyRate: [
    {
      validator: (_rule, value, callback) => {
        if (form.subsidyMethod !== 'RATE') {
          callback()
          return
        }
        if (value === undefined || value === null) {
          callback(new Error('比例补贴必须填写补贴比例'))
          return
        }
        const rate = Number(value)
        if (rate <= 0 || rate > 1) {
          callback(new Error('补贴比例必须大于 0 且不超过 1'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  currencyCode: [
    { required: true, message: '请输入币种', trigger: 'blur' },
    { max: 8, message: '币种长度不能超过 8 个字符', trigger: 'blur' }
  ],
  effectiveFrom: [{ required: true, message: '请选择生效日期', trigger: 'change' }],
  effectiveTo: [
    {
      validator: (_rule, value, callback) => {
        if (value && form.effectiveFrom && String(value) < form.effectiveFrom) {
          callback(new Error('失效日期不能早于生效日期'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ]
})

function resetForm(): void {
  form.subsidyCode = ''
  form.subsidyName = ''
  form.employeeType = ''
  form.departmentId = ''
  form.mealPeriodId = ''
  form.subsidyMethod = 'FIXED_AMOUNT'
  form.subsidyAmount = undefined
  form.subsidyRate = undefined
  form.maxSubsidyAmount = undefined
  form.currencyCode = 'CNY'
  form.effectiveFrom = ''
  form.effectiveTo = ''
  form.changeReason = ''
  formRef.value?.clearValidate()
}

function fillForm(data: CanteenSubsidyRuleVO): void {
  form.subsidyCode = data.subsidyCode ?? ''
  form.subsidyName = data.subsidyName ?? ''
  form.employeeType = data.employeeType ?? ''
  form.departmentId = data.departmentId ?? ''
  form.mealPeriodId = data.mealPeriodId ?? ''
  form.subsidyMethod = (data.subsidyMethod as CanteenSubsidyMethod) || 'FIXED_AMOUNT'
  form.subsidyAmount = data.subsidyAmount === null || data.subsidyAmount === undefined
    ? undefined
    : Number(data.subsidyAmount)
  form.subsidyRate = data.subsidyRate === null || data.subsidyRate === undefined
    ? undefined
    : Number(data.subsidyRate)
  form.maxSubsidyAmount = data.maxSubsidyAmount === null || data.maxSubsidyAmount === undefined
    ? undefined
    : Number(data.maxSubsidyAmount)
  form.currencyCode = data.currencyCode ?? 'CNY'
  form.effectiveFrom = data.effectiveFrom ?? ''
  form.effectiveTo = data.effectiveTo ?? ''
  form.changeReason = ''
  formRef.value?.clearValidate()
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增补贴标准权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增补贴标准')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
}

async function openEdit(row: CanteenSubsidyRuleVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑补贴标准权限')
    return
  }
  if (row.status !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的补贴标准允许修改')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  fillForm(row)
  formVisible.value = true
  formLoading.value = true
  try {
    const result = await getCanteenSubsidyRule(row.id, companyKey.value)
    if (formMode.value === 'edit' && currentId.value === row.id) {
      fillForm(result)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formLoading.value = false
  }
}

async function submitForm(): Promise<void> {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法保存补贴标准')
    return
  }
  const departmentId = form.departmentId.trim()
  if (departmentId !== '' && !isNumericId(departmentId)) {
    ElMessage.warning('部门ID必须为数字')
    return
  }
  const mealPeriodId = form.mealPeriodId.trim()
  if (mealPeriodId !== '' && !isNumericId(mealPeriodId)) {
    ElMessage.warning('餐次ID必须为数字')
    return
  }
  const payload = {
    companyId: companyKey.value,
    subsidyCode: form.subsidyCode.trim(),
    subsidyName: form.subsidyName.trim(),
    employeeType: form.employeeType.trim() || null,
    departmentId: departmentId || null,
    mealPeriodId: mealPeriodId || null,
    subsidyMethod: form.subsidyMethod,
    subsidyAmount: form.subsidyMethod === 'FIXED_AMOUNT' ? (form.subsidyAmount ?? null) : null,
    subsidyRate: form.subsidyMethod === 'RATE' ? (form.subsidyRate ?? null) : null,
    maxSubsidyAmount: form.maxSubsidyAmount ?? null,
    currencyCode: form.currencyCode.trim(),
    effectiveFrom: form.effectiveFrom,
    effectiveTo: form.effectiveTo || null,
    changeReason: form.changeReason.trim() || null
  }
  formSubmitting.value = true
  try {
    if (formMode.value === 'create') {
      await createCanteenSubsidyRule(payload)
      ElMessage.success('补贴标准已创建（草稿）')
    } else {
      await updateCanteenSubsidyRule(currentId.value, payload)
      ElMessage.success('补贴标准已更新')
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
const statusSubmitting = ref(false)
const statusRow = ref<CanteenSubsidyRuleVO | null>(null)
const statusTargets = ref<CanteenSubsidyRuleStatus[]>([])
const statusForm = reactive<{ targetStatus: CanteenSubsidyRuleStatus | ''; reason: string }>({
  targetStatus: '',
  reason: ''
})

function openStatus(row: CanteenSubsidyRuleVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更补贴标准状态的权限')
    return
  }
  const targets = subsidyRuleStatusTransitions(row.status)
  if (targets.length === 0) {
    ElMessage.warning('当前状态不允许变更')
    return
  }
  statusRow.value = row
  statusTargets.value = targets
  statusForm.targetStatus = targets[0]
  statusForm.reason = ''
  statusVisible.value = true
}

async function submitStatus(): Promise<void> {
  if (!statusRow.value) return
  if (statusForm.targetStatus === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法变更状态')
    return
  }
  statusSubmitting.value = true
  try {
    await changeCanteenSubsidyRuleStatus(statusRow.value.id, {
      companyId: companyKey.value,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || undefined
    })
    ElMessage.success('补贴标准状态已变更')
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  statusVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  rows.value = []
  total.value = 0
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
  <div class="canteen-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="canteen-page__alert"
      title="当前未解析到公司上下文，无法查询补贴标准，请先选择公司。"
    />

    <el-card shadow="never" class="canteen-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="编码/名称"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="员工类型">
          <el-input
            v-model="query.employeeType"
            clearable
            maxlength="32"
            placeholder="如 EMPLOYEE"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="补贴方式">
          <el-select v-model="query.subsidyMethod" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in CANTEEN_SUBSIDY_METHOD_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in CANTEEN_SUBSIDY_RULE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="canteen-page__toolbar">
          <span class="canteen-page__title">补贴标准</span>
          <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
            新增补贴标准
          </el-button>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无补贴标准">
        <el-table-column label="编码" prop="subsidyCode" min-width="140" show-overflow-tooltip />
        <el-table-column label="名称" prop="subsidyName" min-width="160" show-overflow-tooltip />
        <el-table-column label="补贴方式" width="120" align="center">
          <template #default="{ row }">
            {{ subsidyMethodLabel(row.subsidyMethod) }}
          </template>
        </el-table-column>
        <el-table-column label="补贴金额" width="110" align="right">
          <template #default="{ row }">
            {{ row.subsidyAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="补贴比例" width="110" align="right">
          <template #default="{ row }">
            {{ row.subsidyRate ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="封顶金额" width="110" align="right">
          <template #default="{ row }">
            {{ row.maxSubsidyAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="币种" width="80" align="center" prop="currencyCode" />
        <el-table-column label="员工类型" width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.employeeType || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="生效日期" width="120" prop="effectiveFrom" />
        <el-table-column label="失效日期" width="120">
          <template #default="{ row }">
            {{ row.effectiveTo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="subsidyRuleStatusTagType(row.status)" size="small">
              {{ subsidyRuleStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.status === 'DRAFT'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && subsidyRuleStatusTransitions(row.status).length > 0"
              link
              type="success"
              size="small"
              @click="openStatus(row)"
            >
              状态变更
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="canteen-page__pagination">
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

    <el-dialog
      v-model="formVisible"
      :title="formMode === 'create' ? '新增补贴标准' : '编辑补贴标准'"
      width="720px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form
        ref="formRef"
        v-loading="formLoading"
        :model="form"
        :rules="rules"
        label-width="110px"
      >
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="补贴标准编码" prop="subsidyCode">
              <el-input
                v-model="form.subsidyCode"
                maxlength="64"
                :disabled="formMode === 'edit'"
                placeholder="唯一编码"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="补贴标准名称" prop="subsidyName">
              <el-input v-model="form.subsidyName" maxlength="128" placeholder="名称" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="补贴方式" prop="subsidyMethod">
              <el-select v-model="form.subsidyMethod" style="width: 100%">
                <el-option
                  v-for="item in CANTEEN_SUBSIDY_METHOD_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种" prop="currencyCode">
              <el-input v-model="form.currencyCode" maxlength="8" placeholder="如 CNY" />
            </el-form-item>
          </el-col>
          <el-col v-if="form.subsidyMethod === 'FIXED_AMOUNT'" :span="12">
            <el-form-item label="补贴金额" prop="subsidyAmount">
              <el-input-number
                v-model="form.subsidyAmount"
                :min="0"
                :precision="2"
                :controls="false"
                placeholder="固定金额"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col v-if="form.subsidyMethod === 'RATE'" :span="12">
            <el-form-item label="补贴比例" prop="subsidyRate">
              <el-input-number
                v-model="form.subsidyRate"
                :min="0"
                :max="1"
                :step="0.01"
                :precision="4"
                :controls="false"
                placeholder="0 < 比例 ≤ 1"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="封顶金额">
              <el-input-number
                v-model="form.maxSubsidyAmount"
                :min="0"
                :precision="2"
                :controls="false"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="员工类型">
              <el-input
                v-model="form.employeeType"
                maxlength="32"
                placeholder="选填，如 EMPLOYEE"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="部门ID">
              <el-input v-model="form.departmentId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="餐次ID">
              <el-input v-model="form.mealPeriodId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="生效日期" prop="effectiveFrom">
              <el-date-picker
                v-model="form.effectiveFrom"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="生效日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="失效日期" prop="effectiveTo">
              <el-date-picker
                v-model="form.effectiveTo"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="变更原因">
              <el-input
                v-model="form.changeReason"
                type="textarea"
                :rows="2"
                maxlength="1000"
                show-word-limit
                placeholder="选填"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="statusVisible" title="补贴标准状态变更" width="460px" destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="当前状态">
          <el-tag :type="subsidyRuleStatusTagType(statusRow?.status)" size="small">
            {{ subsidyRuleStatusLabel(statusRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusForm.targetStatus" style="width: 100%">
            <el-option
              v-for="item in statusTargets"
              :key="item"
              :label="subsidyRuleStatusLabel(item)"
              :value="item"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因">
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
        <el-button @click="statusVisible = false">取消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确定</el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="补贴标准详情"
      size="620px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="补贴标准ID">{{ detail.id }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="编码">{{ detail.subsidyCode }}</el-descriptions-item>
          <el-descriptions-item label="名称">{{ detail.subsidyName }}</el-descriptions-item>
          <el-descriptions-item label="补贴方式">{{ subsidyMethodLabel(detail.subsidyMethod) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="subsidyRuleStatusTagType(detail.status)" size="small">
              {{ subsidyRuleStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="补贴金额">{{ detail.subsidyAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="补贴比例">{{ detail.subsidyRate ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="封顶金额">{{ detail.maxSubsidyAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode }}</el-descriptions-item>
          <el-descriptions-item label="员工类型">{{ detail.employeeType || '—' }}</el-descriptions-item>
          <el-descriptions-item label="部门ID">{{ detail.departmentId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="餐次ID">{{ detail.mealPeriodId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="生效日期">{{ detail.effectiveFrom || '—' }}</el-descriptions-item>
          <el-descriptions-item label="失效日期">{{ detail.effectiveTo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.canteen-page__alert {
  margin-bottom: 12px;
}

.canteen-page__filter {
  margin-bottom: 12px;
}

.canteen-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.canteen-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.canteen-page__title {
  font-size: 15px;
  font-weight: 600;
}

.canteen-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
