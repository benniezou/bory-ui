<script setup name="GadResourceCategory" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  changeResourceCategoryStatus,
  createResourceCategory,
  getResourceCategory,
  listResourceCategories,
  listResourceCategoryLifecycle,
  listResourceCategoryVersions,
  rollbackResourceCategory,
  updateResourceCategory
} from '@/api/gad/resource/category'
import {
  RESOURCE_CATEGORY_STATUS_OPTIONS,
  RESOURCE_MANAGEMENT_MODE_OPTIONS,
  RESOURCE_SCOPE_OPTIONS,
  categoryActionLabel,
  managementModeLabel,
  managementModesText,
  parseManagementModes,
  resourceCategoryStatusLabel,
  resourceCategoryStatusTagType,
  resourceScopeLabel,
  resourceScopeTagType,
  type ResourceCategoryLifecycleVO,
  type ResourceCategoryScope,
  type ResourceCategoryStatus,
  type ResourceCategoryUpsertPayload,
  type ResourceCategoryVersionVO,
  type ResourceCategoryVO,
  type ResourceManagementMode
} from '@/types/gad/resource/category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-03 办公资源分类管理页（菜单组件 gad/resource/category/index）。
 *
 * - 列表按公司上下文过滤（含集团级与本公司分类），支持范围、状态、关键字筛选；
 * - 新增/编辑：集团级不带公司，公司级必须归属可写公司，管理模式多选并校验默认模式落在其中；
 * - 状态流转仅支持 草稿→启用、启用→停用、停用→重新启用，停用分类不可编辑；
 * - 版本记录/生命周期回放按权限加载，回退生成新版本且目标版本必须小于当前版本。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:category:list',
  query: 'gad:resource:category:query',
  add: 'gad:resource:category:add',
  edit: 'gad:resource:category:edit',
  status: 'gad:resource:category:status',
  version: 'gad:resource:category:version',
  lifecycle: 'gad:resource:category:lifecycle'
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

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ResourceCategoryVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  scopeType: '',
  status: '',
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
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listResourceCategories({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: companyKey.value,
      scopeType: query.scopeType.trim() || undefined,
      status: query.status.trim() || undefined,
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
  query.scopeType = ''
  query.status = ''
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
const currentVersionNo = ref(0)

interface CategoryFormState {
  parentId: string
  categoryCode: string
  categoryName: string
  managementModes: string[]
  defaultMode: string
  description: string
  scopeType: string
  companyId: string
  sortOrder: number
  originalScopeType: string
}

const form = reactive<CategoryFormState>({
  parentId: '',
  categoryCode: '',
  categoryName: '',
  managementModes: [],
  defaultMode: '',
  description: '',
  scopeType: 'GROUP',
  companyId: '',
  sortOrder: 0,
  originalScopeType: ''
})

let formRequestSeq = 0

const selectedModeOptions = computed<Array<{ value: ResourceManagementMode; label: string }>>(() =>
  RESOURCE_MANAGEMENT_MODE_OPTIONS.filter((option: { value: ResourceManagementMode; label: string }) =>
    form.managementModes.includes(option.value)
  )
)

function resetForm(): void {
  form.parentId = ''
  form.categoryCode = ''
  form.categoryName = ''
  form.managementModes = []
  form.defaultMode = ''
  form.description = ''
  form.scopeType = 'GROUP'
  form.companyId = ''
  form.sortOrder = 0
  form.originalScopeType = ''
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增资源分类权限')
    return
  }
  formRequestSeq += 1
  formLoading.value = false
  resetForm()
  formMode.value = 'create'
  currentId.value = ''
  currentVersionNo.value = 0
  formVisible.value = true
}

async function openEdit(row: ResourceCategoryVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑资源分类权限')
    return
  }
  if (row.status === 'DISABLED') {
    ElMessage.warning('停用状态的分类不可编辑')
    return
  }
  resetForm()
  formMode.value = 'edit'
  currentId.value = row.id
  currentVersionNo.value = row.versionNo ?? 0
  form.originalScopeType = row.scopeType ?? 'GROUP'
  form.parentId = row.parentId ?? ''
  form.categoryCode = row.categoryCode ?? ''
  form.categoryName = row.categoryName ?? ''
  form.managementModes = parseManagementModes(row.managementModes)
  form.defaultMode = row.defaultMode ?? ''
  form.description = row.description ?? ''
  form.scopeType = row.scopeType ?? 'GROUP'
  form.companyId = row.companyId ?? ''
  form.sortOrder = row.sortOrder ?? 0
  formVisible.value = true
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const detail = await getResourceCategory(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    form.parentId = detail.parentId ?? ''
    form.categoryCode = detail.categoryCode ?? ''
    form.categoryName = detail.categoryName ?? ''
    form.managementModes = parseManagementModes(detail.managementModes)
    form.defaultMode = detail.defaultMode ?? ''
    form.description = detail.description ?? ''
    form.scopeType = detail.scopeType ?? 'GROUP'
    form.originalScopeType = detail.scopeType ?? 'GROUP'
    form.companyId = detail.companyId ?? ''
    form.sortOrder = detail.sortOrder ?? 0
    currentVersionNo.value = detail.versionNo ?? 0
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
  if (value === 'GROUP') {
    form.companyId = ''
  } else if (form.companyId.trim() === '') {
    form.companyId = companyKey.value
  }
}

function handleModesChange(): void {
  if (form.defaultMode !== '' && !form.managementModes.includes(form.defaultMode)) {
    form.defaultMode = ''
  }
}

function validateForm(): string | null {
  const parentId = form.parentId.trim()
  if (parentId !== '' && !/^[1-9]\d*$/.test(parentId)) {
    return '上级分类ID必须为正整数'
  }
  const categoryCode = form.categoryCode.trim()
  if (categoryCode === '') return '请输入分类编码'
  if (categoryCode.length > 64) return '分类编码长度不能超过 64 个字符'
  const categoryName = form.categoryName.trim()
  if (categoryName === '') return '请输入分类名称'
  if (categoryName.length > 128) return '分类名称长度不能超过 128 个字符'
  if (form.scopeType !== 'GROUP' && form.scopeType !== 'COMPANY') return '请选择分类范围'
  if (form.scopeType === 'COMPANY') {
    const companyId = form.companyId.trim()
    if (companyId === '') return '公司级分类必须填写公司ID'
    if (!/^[1-9]\d*$/.test(companyId)) return '公司ID必须为正整数'
  }
  if (form.managementModes.length === 0) return '请至少选择一种管理模式'
  const invalidMode = form.managementModes.find(
    (mode: string) => !['INDIVIDUAL', 'BATCH', 'SHARED'].includes(mode)
  )
  if (invalidMode !== undefined) return '存在不支持的管理模式'
  if (form.defaultMode !== '' && !form.managementModes.includes(form.defaultMode)) {
    return '默认管理模式必须属于已选管理模式'
  }
  if (form.description.trim().length > 1000) return '分类描述长度不能超过 1000 个字符'
  if (!Number.isInteger(form.sortOrder)) return '排序号必须为整数'
  if (formMode.value === 'edit' && form.scopeType !== form.originalScopeType) {
    return '分类归属公司创建后不可变更'
  }
  return null
}

async function handleSubmit(): Promise<void> {
  if (saving.value) return
  const message = validateForm()
  if (message !== null) {
    ElMessage.warning(message)
    return
  }
  const payload: ResourceCategoryUpsertPayload = {
    parentId: form.parentId.trim() === '' ? null : form.parentId.trim(),
    categoryCode: form.categoryCode.trim(),
    categoryName: form.categoryName.trim(),
    managementModes: form.managementModes.map((mode: string) => mode as ResourceManagementMode),
    defaultMode: form.defaultMode.trim() === '' ? null : form.defaultMode.trim(),
    description: form.description.trim() === '' ? null : form.description.trim(),
    scopeType: form.scopeType as ResourceCategoryScope,
    companyId: form.scopeType === 'COMPANY' ? form.companyId.trim() : null,
    sortOrder: form.sortOrder
  }
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createResourceCategory(payload)
      ElMessage.success('资源分类创建成功')
    } else {
      await updateResourceCategory(currentId.value, payload)
      ElMessage.success('资源分类更新成功')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 详情 / 版本 / 生命周期

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ResourceCategoryVO | null>(null)
const versions = ref<ResourceCategoryVersionVO[]>([])
const lifecycle = ref<ResourceCategoryLifecycleVO[]>([])
const versionsLoading = ref(false)
const lifecycleLoading = ref(false)
const detailTab = ref('basic')
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  versions.value = []
  lifecycle.value = []
  detailTab.value = 'basic'
  try {
    const result = await getResourceCategory(id, companyKey.value)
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
  if (hasPermission(PERM.version)) {
    versionsLoading.value = true
    try {
      const result = await listResourceCategoryVersions(id, companyKey.value)
      if (seq !== detailRequestSeq) return
      versions.value = result
    } catch (error) {
      if (seq !== detailRequestSeq) return
      ElMessage.error(errorMessage(error))
    } finally {
      if (seq === detailRequestSeq) versionsLoading.value = false
    }
  }
  if (hasPermission(PERM.lifecycle)) {
    lifecycleLoading.value = true
    try {
      const result = await listResourceCategoryLifecycle(id, companyKey.value)
      if (seq !== detailRequestSeq) return
      lifecycle.value = result
    } catch (error) {
      if (seq !== detailRequestSeq) return
      ElMessage.error(errorMessage(error))
    } finally {
      if (seq === detailRequestSeq) lifecycleLoading.value = false
    }
  }
}

function openDetail(row: ResourceCategoryVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资源分类详情的权限')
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
    versionsLoading.value = false
    lifecycleLoading.value = false
    detail.value = null
    versions.value = []
    lifecycle.value = []
  }
}

// ---------------------------------------------------------------- 状态流转

const statusVisible = ref(false)
const statusSaving = ref(false)
const statusTarget = ref<ResourceCategoryStatus>('ACTIVE')
const statusRow = ref<ResourceCategoryVO | null>(null)
const statusForm = reactive({
  changeReason: '',
  impactSnapshot: ''
})

function nextStatus(current?: string | null): ResourceCategoryStatus | null {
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

function openStatus(row: ResourceCategoryVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更资源分类状态的权限')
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
  const impact = statusForm.impactSnapshot.trim()
  if (reason.length > 1000) {
    ElMessage.warning('变更原因长度不能超过 1000 个字符')
    return
  }
  if (impact !== '' && !isJsonText(impact)) {
    ElMessage.warning('影响快照必须为合法 JSON')
    return
  }
  statusSaving.value = true
  try {
    await changeResourceCategoryStatus(
      row.id,
      {
        targetStatus: statusTarget.value,
        changeReason: reason === '' ? null : reason,
        impactSnapshot: impact === '' ? null : impact
      },
      companyKey.value
    )
    ElMessage.success(`资源分类${statusActionLabel(row.status)}成功`)
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSaving.value = false
  }
}

// ---------------------------------------------------------------- 版本回退

const rollbackVisible = ref(false)
const rollbackSaving = ref(false)
const rollbackRow = ref<ResourceCategoryVO | null>(null)
const rollbackForm = reactive({
  targetVersionNo: 1,
  actionReason: ''
})

function openRollback(row: ResourceCategoryVO): void {
  if (!hasPermission(PERM.lifecycle)) {
    ElMessage.warning('当前用户没有资源分类回退的权限')
    return
  }
  const currentVersion = row.versionNo ?? 0
  if (currentVersion <= 1) {
    ElMessage.warning('当前分类没有可回退的历史版本')
    return
  }
  rollbackRow.value = row
  rollbackForm.targetVersionNo = currentVersion - 1
  rollbackForm.actionReason = ''
  rollbackVisible.value = true
}

function handleRollbackVisibleChange(value: boolean): void {
  rollbackVisible.value = value
  if (!value) {
    rollbackSaving.value = false
    rollbackRow.value = null
  }
}

async function handleRollbackSubmit(): Promise<void> {
  if (rollbackSaving.value) return
  const row = rollbackRow.value
  if (row === null) return
  const currentVersion = row.versionNo ?? 0
  const targetVersionNo = rollbackForm.targetVersionNo
  if (!Number.isInteger(targetVersionNo) || targetVersionNo <= 0) {
    ElMessage.warning('目标版本号必须为正整数')
    return
  }
  if (targetVersionNo >= currentVersion) {
    ElMessage.warning(`目标版本号必须小于当前版本号 v${currentVersion}`)
    return
  }
  const reason = rollbackForm.actionReason.trim()
  if (reason === '') {
    ElMessage.warning('请输入回退原因')
    return
  }
  if (reason.length > 1000) {
    ElMessage.warning('回退原因长度不能超过 1000 个字符')
    return
  }
  rollbackSaving.value = true
  try {
    await rollbackResourceCategory(
      row.id,
      { targetVersionNo, actionReason: reason },
      companyKey.value
    )
    ElMessage.success('资源分类回退成功')
    rollbackVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    rollbackSaving.value = false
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
  detail.value = null
  versionsLoading.value = false
  lifecycleLoading.value = false
  versions.value = []
  lifecycle.value = []
  statusVisible.value = false
  rollbackVisible.value = false
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="category-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="category-page__alert"
      title="当前未解析到公司上下文，请先选择公司后再查询资源分类。"
    />

    <el-card shadow="never" class="category-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="分类范围">
          <el-select v-model="query.scopeType" clearable placeholder="全部" style="width: 160px">
            <el-option
              v-for="item in RESOURCE_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in RESOURCE_CATEGORY_STATUS_OPTIONS"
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
            maxlength="128"
            placeholder="编码/名称"
            style="width: 190px"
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
        <div class="category-page__toolbar">
          <span class="category-page__title">资源分类</span>
          <div class="category-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增分类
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
        empty-text="暂无资源分类"
      >
        <el-table-column label="分类编码" prop="categoryCode" min-width="140" show-overflow-tooltip />
        <el-table-column label="分类名称" prop="categoryName" min-width="150" show-overflow-tooltip />
        <el-table-column label="范围" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="resourceScopeTagType(row.scopeType)" size="small">
              {{ resourceScopeLabel(row.scopeType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="所属公司" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.companyId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="管理模式" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ managementModesText(row.managementModes) }}
          </template>
        </el-table-column>
        <el-table-column label="默认模式" width="95" align="center">
          <template #default="{ row }">
            {{ managementModeLabel(row.defaultMode) }}
          </template>
        </el-table-column>
        <el-table-column label="层级" width="70" align="center">
          <template #default="{ row }">
            {{ row.categoryLevel ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="resourceCategoryStatusTagType(row.status)" size="small">
              {{ resourceCategoryStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="版本" width="75" align="center">
          <template #default="{ row }">
            v{{ row.versionNo ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="排序" width="70" align="center">
          <template #default="{ row }">
            {{ row.sortOrder ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="290" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.status !== 'DISABLED'"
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
            <el-button
              v-if="hasPermission(PERM.lifecycle) && (row.versionNo ?? 0) > 1"
              link
              type="danger"
              size="small"
              @click="openRollback(row)"
            >
              回退
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="category-page__pagination">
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
      :title="formMode === 'create' ? '新增资源分类' : '编辑资源分类'"
      width="640px"
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form v-loading="formLoading" label-width="110px">
        <el-form-item label="上级分类ID">
          <el-input v-model="form.parentId" clearable maxlength="19" placeholder="选填，正整数ID" />
        </el-form-item>
        <el-form-item label="分类编码" required>
          <el-input v-model="form.categoryCode" clearable maxlength="64" placeholder="最多 64 个字符" />
        </el-form-item>
        <el-form-item label="分类名称" required>
          <el-input v-model="form.categoryName" clearable maxlength="128" placeholder="最多 128 个字符" />
        </el-form-item>
        <el-form-item label="分类范围" required>
          <el-radio-group v-model="form.scopeType" @change="handleScopeChange">
            <el-radio
              v-for="item in RESOURCE_SCOPE_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.scopeType === 'COMPANY'" label="所属公司ID" required>
          <el-input
            v-model="form.companyId"
            clearable
            maxlength="19"
            placeholder="公司ID（正整数）"
            :disabled="formMode === 'edit'"
          />
        </el-form-item>
        <el-form-item label="管理模式" required>
          <el-checkbox-group v-model="form.managementModes" @change="handleModesChange">
            <el-checkbox
              v-for="item in RESOURCE_MANAGEMENT_MODE_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="默认模式">
          <el-select v-model="form.defaultMode" clearable placeholder="选填，需属于已选模式" style="width: 100%">
            <el-option
              v-for="item in selectedModeOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="排序号">
          <el-input-number v-model="form.sortOrder" :min="0" :precision="0" controls-position="right" />
        </el-form-item>
        <el-form-item label="分类描述">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，最多 1000 个字符"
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
      title="资源分类详情"
      size="760px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-tabs v-model="detailTab">
          <el-tab-pane label="基本信息" name="basic">
            <el-descriptions v-if="detail" :column="2" border>
              <el-descriptions-item label="分类编码">{{ detail.categoryCode || '—' }}</el-descriptions-item>
              <el-descriptions-item label="分类名称">{{ detail.categoryName || '—' }}</el-descriptions-item>
              <el-descriptions-item label="分类范围">
                <el-tag :type="resourceScopeTagType(detail.scopeType)" size="small">
                  {{ resourceScopeLabel(detail.scopeType) }}
                </el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="所属公司">{{ detail.companyId || '—' }}</el-descriptions-item>
              <el-descriptions-item label="上级分类">{{ detail.parentId || '—' }}</el-descriptions-item>
              <el-descriptions-item label="分类层级">{{ detail.categoryLevel ?? '—' }}</el-descriptions-item>
              <el-descriptions-item label="分类路径" :span="2">{{ detail.categoryPath || '—' }}</el-descriptions-item>
              <el-descriptions-item label="管理模式">{{ managementModesText(detail.managementModes) }}</el-descriptions-item>
              <el-descriptions-item label="默认模式">{{ managementModeLabel(detail.defaultMode) }}</el-descriptions-item>
              <el-descriptions-item label="状态">
                <el-tag :type="resourceCategoryStatusTagType(detail.status)" size="small">
                  {{ resourceCategoryStatusLabel(detail.status) }}
                </el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="版本号">v{{ detail.versionNo ?? 0 }}</el-descriptions-item>
              <el-descriptions-item label="排序号">{{ detail.sortOrder ?? 0 }}</el-descriptions-item>
              <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
              <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
              <el-descriptions-item label="更新人">{{ detail.updatedBy || '—' }}</el-descriptions-item>
              <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
              <el-descriptions-item label="分类描述" :span="2">{{ detail.description || '—' }}</el-descriptions-item>
            </el-descriptions>
            <el-empty v-else description="暂无详情" />
          </el-tab-pane>
          <el-tab-pane v-if="hasPermission(PERM.version)" label="版本记录" name="versions">
            <el-table v-loading="versionsLoading" :data="versions" border stripe size="small" empty-text="暂无版本记录">
              <el-table-column label="版本" width="70" align="center">
                <template #default="{ row }">v{{ row.versionNo ?? 0 }}</template>
              </el-table-column>
              <el-table-column label="上级分类" width="100" show-overflow-tooltip>
                <template #default="{ row }">{{ row.parentId || '—' }}</template>
              </el-table-column>
              <el-table-column label="分类路径" prop="categoryPath" min-width="160" show-overflow-tooltip />
              <el-table-column label="变更原因" prop="changeReason" min-width="160" show-overflow-tooltip />
              <el-table-column label="操作人" width="100" show-overflow-tooltip>
                <template #default="{ row }">{{ row.operatorId || '—' }}</template>
              </el-table-column>
              <el-table-column label="操作时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.operatedAt) }}</template>
              </el-table-column>
              <el-table-column label="生效时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.effectiveAt) }}</template>
              </el-table-column>
              <el-table-column label="配置快照" prop="configSnapshot" min-width="200" show-overflow-tooltip />
            </el-table>
          </el-tab-pane>
          <el-tab-pane v-if="hasPermission(PERM.lifecycle)" label="生命周期" name="lifecycle">
            <el-table v-loading="lifecycleLoading" :data="lifecycle" border stripe size="small" empty-text="暂无生命周期记录">
              <el-table-column label="版本" width="70" align="center">
                <template #default="{ row }">v{{ row.versionNo ?? 0 }}</template>
              </el-table-column>
              <el-table-column label="动作" width="95" align="center">
                <template #default="{ row }">{{ categoryActionLabel(row.actionType) }}</template>
              </el-table-column>
              <el-table-column label="状态变化" width="140" align="center">
                <template #default="{ row }">
                  {{ resourceCategoryStatusLabel(row.beforeStatus) }} → {{ resourceCategoryStatusLabel(row.afterStatus) }}
                </template>
              </el-table-column>
              <el-table-column label="动作原因" prop="actionReason" min-width="150" show-overflow-tooltip />
              <el-table-column label="影响快照" prop="impactSnapshot" min-width="160" show-overflow-tooltip />
              <el-table-column label="操作人" width="100" show-overflow-tooltip>
                <template #default="{ row }">{{ row.operatorId || '—' }}</template>
              </el-table-column>
              <el-table-column label="复核人" width="100" show-overflow-tooltip>
                <template #default="{ row }">{{ row.reviewerId || '—' }}</template>
              </el-table-column>
              <el-table-column label="复核结果" width="100" show-overflow-tooltip>
                <template #default="{ row }">{{ row.reviewResult || '—' }}</template>
              </el-table-column>
              <el-table-column label="操作时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
              </el-table-column>
              <el-table-column label="生效时间" width="160">
                <template #default="{ row }">{{ formatDateTime(row.effectiveAt) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </div>
    </el-drawer>

    <el-dialog
      :model-value="statusVisible"
      :title="`${statusActionLabel(statusRow?.status)}资源分类`"
      width="520px"
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-form label-width="100px">
        <el-form-item label="当前状态">
          <el-tag :type="resourceCategoryStatusTagType(statusRow?.status)" size="small">
            {{ resourceCategoryStatusLabel(statusRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态">
          <el-tag type="primary" size="small">{{ resourceCategoryStatusLabel(statusTarget) }}</el-tag>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="statusForm.changeReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，留空由后端按默认原因记录"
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

    <el-dialog
      :model-value="rollbackVisible"
      title="资源分类版本回退"
      width="520px"
      :close-on-click-modal="false"
      @update:model-value="handleRollbackVisibleChange"
    >
      <el-form label-width="100px">
        <el-form-item label="分类名称">{{ rollbackRow?.categoryName || '—' }}</el-form-item>
        <el-form-item label="当前版本">v{{ rollbackRow?.versionNo ?? 0 }}</el-form-item>
        <el-form-item label="目标版本" required>
          <el-input-number
            v-model="rollbackForm.targetVersionNo"
            :min="1"
            :max="Math.max((rollbackRow?.versionNo ?? 1) - 1, 1)"
            :precision="0"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="回退原因" required>
          <el-input
            v-model="rollbackForm.actionReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="必填，最多 1000 个字符"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleRollbackVisibleChange(false)">取消</el-button>
        <el-button type="danger" :loading="rollbackSaving" @click="handleRollbackSubmit">确认回退</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.category-page__alert {
  margin-bottom: 12px;
}

.category-page__filter {
  margin-bottom: 12px;
}

.category-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.category-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.category-page__title {
  font-weight: 600;
}

.category-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
