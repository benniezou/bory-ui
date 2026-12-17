<script setup name="GadResourceCategoryRule" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  changeCategoryRuleStatus,
  createCategoryRule,
  getCategoryRule,
  listCategoryRuleHistory,
  listCategoryRules,
  updateCategoryRule
} from '@/api/gad/resource/category-rule'
import {
  CATEGORY_RULE_PRIORITY_OPTIONS,
  CATEGORY_RULE_SCOPE_OPTIONS,
  CATEGORY_RULE_STATUS_OPTIONS,
  CATEGORY_RULE_TYPE_OPTIONS,
  categoryRulePriorityLabel,
  categoryRuleScopeLabel,
  categoryRuleScopeTagType,
  categoryRuleStatusLabel,
  categoryRuleStatusTagType,
  categoryRuleTypeLabel,
  type CategoryRuleHistoryVO,
  type CategoryRuleScopeType,
  type CategoryRuleStatus,
  type CategoryRuleUpsertPayload,
  type CategoryRuleVO
} from '@/types/gad/resource/category-rule'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-03 资源分类规则页（菜单组件 gad/resource/category-rule/index）。
 *
 * - 列表支持分类ID、规则类型、范围、状态、公司ID、关键字筛选；
 * - 新增为草稿态，GROUP/CATEGORY 不带公司，COMPANY 必须归属可写公司；规则配置必填且为合法 JSON；
 * - 仅非生效状态允许编辑，编辑必须填写变更原因；更新与状态变更均写入规则历史；
 * - 状态流转仅支持 草稿→生效、生效→停用、停用→生效，状态变更必须填写变更原因。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:rule:list',
  query: 'gad:resource:rule:query',
  add: 'gad:resource:rule:add',
  edit: 'gad:resource:rule:edit',
  status: 'gad:resource:rule:status',
  history: 'gad:resource:rule:history'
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

function isJsonText(text: string): boolean {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}

function isPositiveId(text: string): boolean {
  return /^[1-9]\d*$/.test(text)
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CategoryRuleVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  categoryId: '',
  ruleType: '',
  scopeType: '',
  status: '',
  companyId: '',
  keyword: ''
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
  const categoryId = query.categoryId.trim()
  if (categoryId !== '' && !isPositiveId(categoryId)) {
    ElMessage.warning('资源分类ID必须为正整数')
    return
  }
  const filterCompanyId = query.companyId.trim()
  if (filterCompanyId !== '' && !isPositiveId(filterCompanyId)) {
    ElMessage.warning('公司ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCategoryRules({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      categoryId: categoryId || undefined,
      ruleType: query.ruleType.trim() || undefined,
      scopeType: query.scopeType.trim() || undefined,
      status: query.status.trim() || undefined,
      companyId: filterCompanyId || undefined,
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
  const categoryId = query.categoryId.trim()
  if (categoryId !== '' && !isPositiveId(categoryId)) {
    ElMessage.warning('资源分类ID必须为正整数')
    return
  }
  const filterCompanyId = query.companyId.trim()
  if (filterCompanyId !== '' && !isPositiveId(filterCompanyId)) {
    ElMessage.warning('公司ID必须为正整数')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.categoryId = ''
  query.ruleType = ''
  query.scopeType = ''
  query.status = ''
  query.companyId = ''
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

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const saving = ref(false)
const currentId = ref('')
const currentCategoryId = ref('')

interface CategoryRuleFormState {
  categoryId: string
  ruleType: string
  ruleCode: string
  ruleName: string
  scopeType: string
  companyId: string
  priorityLevel: string
  ruleConfig: string
  effectiveFrom: string
  effectiveTo: string
  changeReason: string
  impactSnapshot: string
}

const form = reactive<CategoryRuleFormState>({
  categoryId: '',
  ruleType: 'LIFECYCLE',
  ruleCode: '',
  ruleName: '',
  scopeType: 'GROUP',
  companyId: '',
  priorityLevel: 'CATEGORY',
  ruleConfig: '{}',
  effectiveFrom: '',
  effectiveTo: '',
  changeReason: '',
  impactSnapshot: ''
})

const changeReasonRequired = computed<boolean>(() => formMode.value === 'edit')

let formRequestSeq = 0

function resetForm(): void {
  form.categoryId = ''
  form.ruleType = 'LIFECYCLE'
  form.ruleCode = ''
  form.ruleName = ''
  form.scopeType = 'GROUP'
  form.companyId = ''
  form.priorityLevel = 'CATEGORY'
  form.ruleConfig = '{}'
  form.effectiveFrom = ''
  form.effectiveTo = ''
  form.changeReason = ''
  form.impactSnapshot = ''
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增分类规则权限')
    return
  }
  formRequestSeq += 1
  formLoading.value = false
  resetForm()
  form.categoryId = query.categoryId.trim()
  formMode.value = 'create'
  currentId.value = ''
  currentCategoryId.value = ''
  formVisible.value = true
}

async function openEdit(row: CategoryRuleVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑分类规则权限')
    return
  }
  if (row.status === 'ACTIVE') {
    ElMessage.warning('生效状态的分类规则不可编辑')
    return
  }
  resetForm()
  formMode.value = 'edit'
  currentId.value = row.id
  currentCategoryId.value = row.categoryId ?? ''
  form.categoryId = row.categoryId ?? ''
  form.ruleType = row.ruleType ?? 'LIFECYCLE'
  form.ruleCode = row.ruleCode ?? ''
  form.ruleName = row.ruleName ?? ''
  form.scopeType = row.scopeType ?? 'GROUP'
  form.companyId = row.companyId ?? ''
  form.priorityLevel = row.priorityLevel ?? 'CATEGORY'
  form.ruleConfig = row.ruleConfig ?? ''
  form.effectiveFrom = row.effectiveFrom ?? ''
  form.effectiveTo = row.effectiveTo ?? ''
  form.impactSnapshot = ''
  formVisible.value = true
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const detail = await getCategoryRule(row.id)
    if (seq !== formRequestSeq) return
    currentCategoryId.value = detail.categoryId ?? ''
    form.categoryId = detail.categoryId ?? ''
    form.ruleType = detail.ruleType ?? 'LIFECYCLE'
    form.ruleCode = detail.ruleCode ?? ''
    form.ruleName = detail.ruleName ?? ''
    form.scopeType = detail.scopeType ?? 'GROUP'
    form.companyId = detail.companyId ?? ''
    form.priorityLevel = detail.priorityLevel ?? 'CATEGORY'
    form.ruleConfig = detail.ruleConfig ?? ''
    form.effectiveFrom = detail.effectiveFrom ?? ''
    form.effectiveTo = detail.effectiveTo ?? ''
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    formRequestSeq += 1
    formLoading.value = false
  }
}

function handleScopeChange(value: string): void {
  if (value === 'COMPANY') {
    if (form.companyId.trim() === '') form.companyId = companyKey.value
  } else {
    form.companyId = ''
  }
}

function validateForm(): string | null {
  const categoryId = form.categoryId.trim()
  if (categoryId === '') return '请输入资源分类ID'
  if (!isPositiveId(categoryId)) return '资源分类ID必须为正整数'
  if (formMode.value === 'edit' && categoryId !== currentCategoryId.value) {
    return '分类规则所属分类创建后不可变更'
  }
  if (!CATEGORY_RULE_TYPE_OPTIONS.some((item: { value: string; label: string }) => item.value === form.ruleType)) {
    return '请选择合法的规则类型'
  }
  const ruleCode = form.ruleCode.trim()
  if (ruleCode === '') return '请输入规则编码'
  if (ruleCode.length > 64) return '规则编码长度不能超过 64 个字符'
  const ruleName = form.ruleName.trim()
  if (ruleName === '') return '请输入规则名称'
  if (ruleName.length > 128) return '规则名称长度不能超过 128 个字符'
  if (!['GROUP', 'COMPANY', 'CATEGORY'].includes(form.scopeType)) return '请选择合法的规则范围'
  if (form.scopeType === 'COMPANY') {
    const companyId = form.companyId.trim()
    if (companyId === '') return '公司级规则必须填写公司ID'
    if (!isPositiveId(companyId)) return '公司ID必须为正整数'
  }
  if (!CATEGORY_RULE_PRIORITY_OPTIONS.some((item: { value: string; label: string }) => item.value === form.priorityLevel)) {
    return '请选择合法的优先级'
  }
  const ruleConfig = form.ruleConfig.trim()
  if (ruleConfig === '') return '请输入规则配置 JSON'
  if (!isJsonText(ruleConfig)) return '规则配置必须为合法 JSON'
  const effectiveFrom = form.effectiveFrom.trim()
  const effectiveTo = form.effectiveTo.trim()
  if (effectiveFrom !== '' && effectiveTo !== '' && effectiveFrom > effectiveTo) {
    return '生效开始时间不得晚于结束时间'
  }
  const changeReason = form.changeReason.trim()
  if (formMode.value === 'edit' && changeReason === '') return '编辑分类规则必须填写变更原因'
  if (changeReason.length > 1000) return '变更原因长度不能超过 1000 个字符'
  const impactSnapshot = form.impactSnapshot.trim()
  if (impactSnapshot !== '' && !isJsonText(impactSnapshot)) return '影响快照必须为合法 JSON'
  return null
}

async function handleSubmit(): Promise<void> {
  if (saving.value) return
  const message = validateForm()
  if (message !== null) {
    ElMessage.warning(message)
    return
  }
  const payload: CategoryRuleUpsertPayload = {
    categoryId: form.categoryId.trim(),
    ruleType: form.ruleType,
    ruleCode: form.ruleCode.trim(),
    ruleName: form.ruleName.trim(),
    scopeType: form.scopeType as CategoryRuleScopeType,
    companyId: form.scopeType === 'COMPANY' ? form.companyId.trim() : null,
    priorityLevel: form.priorityLevel,
    ruleConfig: form.ruleConfig.trim(),
    effectiveFrom: form.effectiveFrom.trim() === '' ? null : form.effectiveFrom.trim(),
    effectiveTo: form.effectiveTo.trim() === '' ? null : form.effectiveTo.trim(),
    changeReason: form.changeReason.trim() === '' ? null : form.changeReason.trim(),
    impactSnapshot: form.impactSnapshot.trim() === '' ? null : form.impactSnapshot.trim()
  }
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createCategoryRule(payload)
      ElMessage.success('分类规则创建成功')
    } else {
      await updateCategoryRule(currentId.value, payload)
      ElMessage.success('分类规则更新成功')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 详情 / 历史

const detailVisible = ref(false)
const detailLoading = ref(false)
const historyLoading = ref(false)
const detail = ref<CategoryRuleVO | null>(null)
const history = ref<CategoryRuleHistoryVO[]>([])
const detailTab = ref('basic')
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  history.value = []
  detailTab.value = 'basic'
  try {
    const result = await getCategoryRule(id)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
    return
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
  if (hasPermission(PERM.history)) {
    historyLoading.value = true
    try {
      const result = await listCategoryRuleHistory(id)
      if (seq !== detailRequestSeq) return
      history.value = result
    } catch (error) {
      if (seq !== detailRequestSeq) return
      ElMessage.error(errorMessage(error))
    } finally {
      if (seq === detailRequestSeq) historyLoading.value = false
    }
  }
}

function openDetail(row: CategoryRuleVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看分类规则详情的权限')
    return
  }
  detail.value = null
  detailVisible.value = true
  void loadDetail(row.id)
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    historyLoading.value = false
    detail.value = null
    history.value = []
  }
}

// ---------------------------------------------------------------- 状态流转

const statusVisible = ref(false)
const statusSaving = ref(false)
const statusTarget = ref<CategoryRuleStatus>('ACTIVE')
const statusRow = ref<CategoryRuleVO | null>(null)
const statusForm = reactive({
  changeReason: '',
  impactSnapshot: ''
})

function nextStatus(current?: string | null): CategoryRuleStatus | null {
  if (current === 'DRAFT') return 'ACTIVE'
  if (current === 'ACTIVE') return 'DISABLED'
  if (current === 'DISABLED') return 'ACTIVE'
  return null
}

function statusActionLabel(current?: string | null): string {
  if (current === 'DRAFT') return '启用'
  if (current === 'ACTIVE') return '停用'
  if (current === 'DISABLED') return '重新启用'
  return '状态变更'
}

function openStatus(row: CategoryRuleVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更分类规则状态的权限')
    return
  }
  const target = nextStatus(row.status)
  if (target === null) {
    ElMessage.warning('当前状态不支持流转')
    return
  }
  statusRow.value = row
  statusTarget.value = target
  statusForm.changeReason = ''
  statusForm.impactSnapshot = ''
  statusVisible.value = true
}

function handleStatusVisibleChange(value: boolean): void {
  statusVisible.value = value
  if (!value) {
    statusSaving.value = false
    statusRow.value = null
  }
}

async function handleStatusSubmit(): Promise<void> {
  if (statusSaving.value) return
  const row = statusRow.value
  if (row === null) return
  const reason = statusForm.changeReason.trim()
  if (reason === '') {
    ElMessage.warning('状态变更必须填写变更原因')
    return
  }
  if (reason.length > 1000) {
    ElMessage.warning('变更原因长度不能超过 1000 个字符')
    return
  }
  const impact = statusForm.impactSnapshot.trim()
  if (impact !== '' && !isJsonText(impact)) {
    ElMessage.warning('影响快照必须为合法 JSON')
    return
  }
  statusSaving.value = true
  try {
    await changeCategoryRuleStatus(row.id, {
      targetStatus: statusTarget.value,
      changeReason: reason,
      impactSnapshot: impact === '' ? null : impact
    })
    ElMessage.success(`分类规则${statusActionLabel(row.status)}成功`)
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSaving.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formRequestSeq += 1
  formVisible.value = false
  formLoading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  historyLoading.value = false
  detail.value = null
  history.value = []
  statusVisible.value = false
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="cat-rule-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="cat-rule-page__alert"
      title="当前未解析到公司上下文，请先选择公司后再查询分类规则。"
    />

    <el-card shadow="never" class="cat-rule-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="资源分类ID">
          <el-input
            v-model="query.categoryId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="规则类型">
          <el-select v-model="query.ruleType" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in CATEGORY_RULE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="规则范围">
          <el-select v-model="query.scopeType" clearable placeholder="全部" style="width: 160px">
            <el-option
              v-for="item in CATEGORY_RULE_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in CATEGORY_RULE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="公司ID">
          <el-input
            v-model="query.companyId"
            clearable
            maxlength="19"
            placeholder="选填，数字ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="规则编码/名称"
            style="width: 160px"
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
        <div class="cat-rule-page__toolbar">
          <span class="cat-rule-page__title">分类规则</span>
          <div class="cat-rule-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增规则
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
        empty-text="暂无分类规则"
      >
        <el-table-column label="规则编码" prop="ruleCode" min-width="140" show-overflow-tooltip />
        <el-table-column label="规则名称" prop="ruleName" min-width="150" show-overflow-tooltip />
        <el-table-column label="资源分类ID" prop="categoryId" min-width="110" show-overflow-tooltip />
        <el-table-column label="规则类型" width="110" align="center">
          <template #default="{ row }">
            {{ categoryRuleTypeLabel(row.ruleType) }}
          </template>
        </el-table-column>
        <el-table-column label="规则范围" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="categoryRuleScopeTagType(row.scopeType)" size="small">
              {{ categoryRuleScopeLabel(row.scopeType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="所属公司" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.companyId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="170" align="center">
          <template #default="{ row }">
            {{ categoryRulePriorityLabel(row.priorityLevel) }}
          </template>
        </el-table-column>
        <el-table-column label="版本" width="70" align="center">
          <template #default="{ row }">
            v{{ row.versionNo ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="85" align="center">
          <template #default="{ row }">
            <el-tag :type="categoryRuleStatusTagType(row.status)" size="small">
              {{ categoryRuleStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="生效开始" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.effectiveFrom) }}
          </template>
        </el-table-column>
        <el-table-column label="生效结束" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.effectiveTo) }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="210" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.status !== 'ACTIVE'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status)"
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              {{ statusActionLabel(row.status) }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="cat-rule-page__pagination">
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
      :model-value="formVisible"
      :title="formMode === 'create' ? '新增分类规则' : '编辑分类规则'"
      width="700px"
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form v-loading="formLoading" label-width="110px">
        <el-form-item label="资源分类ID" required>
          <el-input
            v-model="form.categoryId"
            clearable
            maxlength="19"
            placeholder="正整数ID"
            :disabled="formMode === 'edit'"
          />
        </el-form-item>
        <el-form-item label="规则类型" required>
          <el-select v-model="form.ruleType" placeholder="请选择规则类型" style="width: 100%">
            <el-option
              v-for="item in CATEGORY_RULE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="规则编码" required>
          <el-input v-model="form.ruleCode" clearable maxlength="64" placeholder="最多 64 个字符" />
        </el-form-item>
        <el-form-item label="规则名称" required>
          <el-input v-model="form.ruleName" clearable maxlength="128" placeholder="最多 128 个字符" />
        </el-form-item>
        <el-form-item label="规则范围" required>
          <el-radio-group v-model="form.scopeType" @change="handleScopeChange">
            <el-radio
              v-for="item in CATEGORY_RULE_SCOPE_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.scopeType === 'COMPANY'" label="所属公司ID" required>
          <el-input v-model="form.companyId" clearable maxlength="19" placeholder="公司ID（正整数）" />
        </el-form-item>
        <el-form-item label="优先级">
          <el-select v-model="form.priorityLevel" placeholder="优先级" style="width: 100%">
            <el-option
              v-for="item in CATEGORY_RULE_PRIORITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="规则配置" required>
          <el-input
            v-model="form.ruleConfig"
            type="textarea"
            :rows="4"
            placeholder="必填，合法 JSON"
          />
        </el-form-item>
        <el-form-item label="生效开始">
          <el-date-picker
            v-model="form.effectiveFrom"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填"
            clearable
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="生效结束">
          <el-date-picker
            v-model="form.effectiveTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填，不得早于生效开始"
            clearable
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="变更原因" :required="changeReasonRequired">
          <el-input
            v-model="form.changeReason"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            :placeholder="changeReasonRequired ? '编辑规则必填，最多 1000 个字符' : '选填，留空默认记为创建规则'"
          />
        </el-form-item>
        <el-form-item label="影响快照">
          <el-input
            v-model="form.impactSnapshot"
            type="textarea"
            :rows="2"
            placeholder="选填，合法 JSON"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleFormVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">
          {{ formMode === 'create' ? '创建' : '保存' }}
        </el-button>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="分类规则详情"
      size="820px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-tabs v-model="detailTab">
          <el-tab-pane label="基本信息" name="basic">
            <el-descriptions v-if="detail" :column="2" border>
              <el-descriptions-item label="规则编码">{{ detail.ruleCode || '—' }}</el-descriptions-item>
              <el-descriptions-item label="规则名称">{{ detail.ruleName || '—' }}</el-descriptions-item>
              <el-descriptions-item label="资源分类ID">{{ detail.categoryId || '—' }}</el-descriptions-item>
              <el-descriptions-item label="规则类型">{{ categoryRuleTypeLabel(detail.ruleType) }}</el-descriptions-item>
              <el-descriptions-item label="规则范围">
                <el-tag :type="categoryRuleScopeTagType(detail.scopeType)" size="small">
                  {{ categoryRuleScopeLabel(detail.scopeType) }}
                </el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="所属公司">{{ detail.companyId || '—' }}</el-descriptions-item>
              <el-descriptions-item label="优先级">{{ categoryRulePriorityLabel(detail.priorityLevel) }}</el-descriptions-item>
              <el-descriptions-item label="版本号">v{{ detail.versionNo ?? 0 }}</el-descriptions-item>
              <el-descriptions-item label="状态">
                <el-tag :type="categoryRuleStatusTagType(detail.status)" size="small">
                  {{ categoryRuleStatusLabel(detail.status) }}
                </el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="生效开始">{{ formatDateTime(detail.effectiveFrom) }}</el-descriptions-item>
              <el-descriptions-item label="生效结束">{{ formatDateTime(detail.effectiveTo) }}</el-descriptions-item>
              <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
              <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
              <el-descriptions-item label="更新人">{{ detail.updatedBy || '—' }}</el-descriptions-item>
              <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
              <el-descriptions-item label="规则配置" :span="2">{{ detail.ruleConfig || '—' }}</el-descriptions-item>
            </el-descriptions>
            <el-empty v-else description="暂无详情" />
          </el-tab-pane>
          <el-tab-pane v-if="hasPermission(PERM.history)" label="规则历史" name="history">
            <el-table v-loading="historyLoading" :data="history" border stripe size="small" empty-text="暂无规则历史">
              <el-table-column label="版本" width="70" align="center">
                <template #default="{ row }">v{{ row.versionNo ?? 0 }}</template>
              </el-table-column>
              <el-table-column label="变更原因" prop="changeReason" min-width="170" show-overflow-tooltip />
              <el-table-column label="变更前配置" prop="beforeConfig" min-width="180" show-overflow-tooltip />
              <el-table-column label="变更后配置" prop="afterConfig" min-width="180" show-overflow-tooltip />
              <el-table-column label="影响快照" prop="impactSnapshot" min-width="150" show-overflow-tooltip />
              <el-table-column label="操作人" width="100" show-overflow-tooltip>
                <template #default="{ row }">{{ row.operatorId || '—' }}</template>
              </el-table-column>
              <el-table-column label="操作时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.operatedAt) }}</template>
              </el-table-column>
              <el-table-column label="复核人" width="100" show-overflow-tooltip>
                <template #default="{ row }">{{ row.reviewerId || '—' }}</template>
              </el-table-column>
              <el-table-column label="复核结果" width="100" show-overflow-tooltip>
                <template #default="{ row }">{{ row.reviewResult || '—' }}</template>
              </el-table-column>
              <el-table-column label="复核意见" prop="reviewComment" min-width="150" show-overflow-tooltip />
              <el-table-column label="复核时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.reviewedAt) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </div>
    </el-drawer>

    <el-dialog
      :model-value="statusVisible"
      :title="`${statusActionLabel(statusRow?.status)}分类规则`"
      width="540px"
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-form label-width="100px">
        <el-form-item label="规则名称">{{ statusRow?.ruleName || '—' }}</el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="categoryRuleStatusTagType(statusRow?.status)" size="small">
            {{ categoryRuleStatusLabel(statusRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态">
          <el-tag type="primary" size="small">{{ categoryRuleStatusLabel(statusTarget) }}</el-tag>
        </el-form-item>
        <el-form-item label="变更原因" required>
          <el-input
            v-model="statusForm.changeReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="必填，最多 1000 个字符"
          />
        </el-form-item>
        <el-form-item label="影响快照">
          <el-input
            v-model="statusForm.impactSnapshot"
            type="textarea"
            :rows="3"
            placeholder="选填，必须为合法 JSON"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleStatusVisibleChange(false)">取消</el-button>
        <el-button type="primary" :loading="statusSaving" @click="handleStatusSubmit">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.cat-rule-page__alert {
  margin-bottom: 12px;
}

.cat-rule-page__filter {
  margin-bottom: 12px;
}

.cat-rule-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.cat-rule-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.cat-rule-page__title {
  font-weight: 600;
}

.cat-rule-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
