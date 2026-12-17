<script setup name="GadResourceCategoryAttribute" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  changeCategoryAttributeStatus,
  createCategoryAttribute,
  getCategoryAttribute,
  listCategoryAttributes,
  updateCategoryAttribute
} from '@/api/gad/resource/category-attribute'
import {
  CATEGORY_ATTRIBUTE_FIELD_TYPE_OPTIONS,
  CATEGORY_ATTRIBUTE_PRIORITY_OPTIONS,
  CATEGORY_ATTRIBUTE_STATUS_OPTIONS,
  categoryAttributeFieldTypeLabel,
  categoryAttributeFlagLabel,
  categoryAttributePriorityLabel,
  categoryAttributePriorityTagType,
  categoryAttributeStatusLabel,
  categoryAttributeStatusTagType,
  type CategoryAttributeStatus,
  type CategoryAttributeUpsertPayload,
  type CategoryAttributeVO
} from '@/types/gad/resource/category-attribute'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-03 资源分类属性页（菜单组件 gad/resource/category-attribute/index）。
 *
 * - 列表支持分类ID、字段类型、状态、关键字筛选，按创建时间倒序展示；
 * - 新增必须归属分类，编辑时分类不可变更；同一分类下字段编码唯一；
 * - 校验配置必须为合法 JSON，优先级默认 CATEGORY，状态仅支持启用↔停用互转。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:category-attribute:list',
  query: 'gad:resource:category-attribute:query',
  add: 'gad:resource:category-attribute:add',
  edit: 'gad:resource:category-attribute:edit',
  status: 'gad:resource:category-attribute:status'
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
const rows = ref<CategoryAttributeVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  categoryId: '',
  fieldType: '',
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
  const categoryId = query.categoryId.trim()
  if (categoryId !== '' && !isPositiveId(categoryId)) {
    ElMessage.warning('资源分类ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCategoryAttributes({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      categoryId: categoryId || undefined,
      fieldType: query.fieldType.trim() || undefined,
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
  const categoryId = query.categoryId.trim()
  if (categoryId !== '' && !isPositiveId(categoryId)) {
    ElMessage.warning('资源分类ID必须为正整数')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.categoryId = ''
  query.fieldType = ''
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
const currentCategoryId = ref('')

interface CategoryAttributeFormState {
  categoryId: string
  fieldCode: string
  fieldName: string
  fieldType: string
  isRequired: number
  isVisible: number
  validationConfig: string
  defaultValue: string
  priorityLevel: string
}

const form = reactive<CategoryAttributeFormState>({
  categoryId: '',
  fieldCode: '',
  fieldName: '',
  fieldType: 'TEXT',
  isRequired: 0,
  isVisible: 1,
  validationConfig: '',
  defaultValue: '',
  priorityLevel: 'CATEGORY'
})

let formRequestSeq = 0

function resetForm(): void {
  form.categoryId = ''
  form.fieldCode = ''
  form.fieldName = ''
  form.fieldType = 'TEXT'
  form.isRequired = 0
  form.isVisible = 1
  form.validationConfig = ''
  form.defaultValue = ''
  form.priorityLevel = 'CATEGORY'
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增分类属性权限')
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

async function openEdit(row: CategoryAttributeVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑分类属性权限')
    return
  }
  resetForm()
  formMode.value = 'edit'
  currentId.value = row.id
  currentCategoryId.value = row.categoryId ?? ''
  form.categoryId = row.categoryId ?? ''
  form.fieldCode = row.fieldCode ?? ''
  form.fieldName = row.fieldName ?? ''
  form.fieldType = row.fieldType ?? 'TEXT'
  form.isRequired = row.isRequired ?? 0
  form.isVisible = row.isVisible ?? 1
  form.validationConfig = row.validationConfig ?? ''
  form.defaultValue = row.defaultValue ?? ''
  form.priorityLevel = row.priorityLevel ?? 'CATEGORY'
  formVisible.value = true
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const detail = await getCategoryAttribute(row.id)
    if (seq !== formRequestSeq) return
    currentCategoryId.value = detail.categoryId ?? ''
    form.categoryId = detail.categoryId ?? ''
    form.fieldCode = detail.fieldCode ?? ''
    form.fieldName = detail.fieldName ?? ''
    form.fieldType = detail.fieldType ?? 'TEXT'
    form.isRequired = detail.isRequired ?? 0
    form.isVisible = detail.isVisible ?? 1
    form.validationConfig = detail.validationConfig ?? ''
    form.defaultValue = detail.defaultValue ?? ''
    form.priorityLevel = detail.priorityLevel ?? 'CATEGORY'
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

function validateForm(): string | null {
  const categoryId = form.categoryId.trim()
  if (categoryId === '') return '请输入资源分类ID'
  if (!isPositiveId(categoryId)) return '资源分类ID必须为正整数'
  if (formMode.value === 'edit' && categoryId !== currentCategoryId.value) {
    return '分类属性所属分类创建后不可变更'
  }
  const fieldCode = form.fieldCode.trim()
  if (fieldCode === '') return '请输入字段编码'
  if (fieldCode.length > 64) return '字段编码长度不能超过 64 个字符'
  const fieldName = form.fieldName.trim()
  if (fieldName === '') return '请输入字段名称'
  if (fieldName.length > 128) return '字段名称长度不能超过 128 个字符'
  if (!CATEGORY_ATTRIBUTE_FIELD_TYPE_OPTIONS.some((item: { value: string; label: string }) => item.value === form.fieldType)) {
    return '请选择合法的字段类型'
  }
  if (![0, 1].includes(form.isRequired)) return '是否必填取值只能为 0 或 1'
  if (![0, 1].includes(form.isVisible)) return '是否可见取值只能为 0 或 1'
  const validationConfig = form.validationConfig.trim()
  if (validationConfig !== '' && !isJsonText(validationConfig)) return '校验配置必须为合法 JSON'
  if (form.defaultValue.trim().length > 1000) return '默认值长度不能超过 1000 个字符'
  if (!CATEGORY_ATTRIBUTE_PRIORITY_OPTIONS.some((item: { value: string; label: string }) => item.value === form.priorityLevel)) {
    return '请选择合法的优先级'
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
  const payload: CategoryAttributeUpsertPayload = {
    categoryId: form.categoryId.trim(),
    fieldCode: form.fieldCode.trim(),
    fieldName: form.fieldName.trim(),
    fieldType: form.fieldType,
    isRequired: form.isRequired,
    isVisible: form.isVisible,
    validationConfig: form.validationConfig.trim() === '' ? null : form.validationConfig.trim(),
    defaultValue: form.defaultValue.trim() === '' ? null : form.defaultValue.trim(),
    priorityLevel: form.priorityLevel
  }
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createCategoryAttribute(payload)
      ElMessage.success('分类属性创建成功')
    } else {
      await updateCategoryAttribute(currentId.value, payload)
      ElMessage.success('分类属性更新成功')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<CategoryAttributeVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCategoryAttribute(id)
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

function openDetail(row: CategoryAttributeVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看分类属性详情的权限')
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
    detail.value = null
  }
}

// ---------------------------------------------------------------- 状态流转

const statusVisible = ref(false)
const statusSaving = ref(false)
const statusTarget = ref<CategoryAttributeStatus>('DISABLED')
const statusRow = ref<CategoryAttributeVO | null>(null)
const statusForm = reactive({
  changeReason: ''
})

function nextStatus(current?: string | null): CategoryAttributeStatus | null {
  if (current === 'ACTIVE') return 'DISABLED'
  if (current === 'DISABLED') return 'ACTIVE'
  return null
}

function statusActionLabel(current?: string | null): string {
  if (current === 'ACTIVE') return '停用'
  if (current === 'DISABLED') return '启用'
  return '状态变更'
}

function openStatus(row: CategoryAttributeVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更分类属性状态的权限')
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
  if (reason.length > 1000) {
    ElMessage.warning('变更原因长度不能超过 1000 个字符')
    return
  }
  statusSaving.value = true
  try {
    await changeCategoryAttributeStatus(row.id, {
      targetStatus: statusTarget.value,
      changeReason: reason === '' ? null : reason
    })
    ElMessage.success(`分类属性${statusActionLabel(row.status)}成功`)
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
  detail.value = null
  statusVisible.value = false
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="cat-attr-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="cat-attr-page__alert"
      title="当前未解析到公司上下文，请先选择公司后再查询分类属性。"
    />

    <el-card shadow="never" class="cat-attr-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="资源分类ID">
          <el-input
            v-model="query.categoryId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="字段类型">
          <el-select v-model="query.fieldType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in CATEGORY_ATTRIBUTE_FIELD_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in CATEGORY_ATTRIBUTE_STATUS_OPTIONS"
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
            placeholder="字段编码/名称"
            style="width: 180px"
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
        <div class="cat-attr-page__toolbar">
          <span class="cat-attr-page__title">分类属性</span>
          <div class="cat-attr-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增分类属性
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
        empty-text="暂无分类属性"
      >
        <el-table-column label="资源分类ID" prop="categoryId" min-width="120" show-overflow-tooltip />
        <el-table-column label="字段编码" prop="fieldCode" min-width="140" show-overflow-tooltip />
        <el-table-column label="字段名称" prop="fieldName" min-width="150" show-overflow-tooltip />
        <el-table-column label="字段类型" width="95" align="center">
          <template #default="{ row }">
            {{ categoryAttributeFieldTypeLabel(row.fieldType) }}
          </template>
        </el-table-column>
        <el-table-column label="必填" width="70" align="center">
          <template #default="{ row }">
            {{ categoryAttributeFlagLabel(row.isRequired) }}
          </template>
        </el-table-column>
        <el-table-column label="可见" width="70" align="center">
          <template #default="{ row }">
            {{ categoryAttributeFlagLabel(row.isVisible) }}
          </template>
        </el-table-column>
        <el-table-column label="默认值" prop="defaultValue" min-width="120" show-overflow-tooltip />
        <el-table-column label="优先级" width="170" align="center">
          <template #default="{ row }">
            <el-tag :type="categoryAttributePriorityTagType(row.priorityLevel)" size="small">
              {{ categoryAttributePriorityLabel(row.priorityLevel) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="版本" width="70" align="center">
          <template #default="{ row }">
            v{{ row.versionNo ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="categoryAttributeStatusTagType(row.status)" size="small">
              {{ categoryAttributeStatusLabel(row.status) }}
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
              v-if="hasPermission(PERM.edit)"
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

      <div class="cat-attr-page__pagination">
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
      :title="formMode === 'create' ? '新增分类属性' : '编辑分类属性'"
      width="620px"
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form v-loading="formLoading" label-width="100px">
        <el-form-item label="资源分类ID" required>
          <el-input
            v-model="form.categoryId"
            clearable
            maxlength="19"
            placeholder="正整数ID"
            :disabled="formMode === 'edit'"
          />
        </el-form-item>
        <el-form-item label="字段编码" required>
          <el-input v-model="form.fieldCode" clearable maxlength="64" placeholder="最多 64 个字符" />
        </el-form-item>
        <el-form-item label="字段名称" required>
          <el-input v-model="form.fieldName" clearable maxlength="128" placeholder="最多 128 个字符" />
        </el-form-item>
        <el-form-item label="字段类型" required>
          <el-select v-model="form.fieldType" placeholder="请选择字段类型" style="width: 100%">
            <el-option
              v-for="item in CATEGORY_ATTRIBUTE_FIELD_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="优先级">
          <el-select v-model="form.priorityLevel" placeholder="优先级" style="width: 100%">
            <el-option
              v-for="item in CATEGORY_ATTRIBUTE_PRIORITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="必填">
          <el-switch v-model="form.isRequired" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="可见">
          <el-switch v-model="form.isVisible" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="校验配置">
          <el-input
            v-model="form.validationConfig"
            type="textarea"
            :rows="3"
            placeholder="选填，合法 JSON"
          />
        </el-form-item>
        <el-form-item label="默认值">
          <el-input
            v-model="form.defaultValue"
            clearable
            maxlength="1000"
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
      title="分类属性详情"
      size="620px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="资源分类ID">{{ detail.categoryId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="字段编码">{{ detail.fieldCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="字段名称">{{ detail.fieldName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="字段类型">{{ categoryAttributeFieldTypeLabel(detail.fieldType) }}</el-descriptions-item>
          <el-descriptions-item label="必填">{{ categoryAttributeFlagLabel(detail.isRequired) }}</el-descriptions-item>
          <el-descriptions-item label="可见">{{ categoryAttributeFlagLabel(detail.isVisible) }}</el-descriptions-item>
          <el-descriptions-item label="默认值">{{ detail.defaultValue || '—' }}</el-descriptions-item>
          <el-descriptions-item label="优先级">
            <el-tag :type="categoryAttributePriorityTagType(detail.priorityLevel)" size="small">
              {{ categoryAttributePriorityLabel(detail.priorityLevel) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="版本号">v{{ detail.versionNo ?? 0 }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="categoryAttributeStatusTagType(detail.status)" size="small">
              {{ categoryAttributeStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="校验配置" :span="2">{{ detail.validationConfig || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      :model-value="statusVisible"
      :title="`${statusActionLabel(statusRow?.status)}分类属性`"
      width="500px"
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-form label-width="100px">
        <el-form-item label="字段名称">{{ statusRow?.fieldName || '—' }}</el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="categoryAttributeStatusTagType(statusRow?.status)" size="small">
            {{ categoryAttributeStatusLabel(statusRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态">
          <el-tag type="primary" size="small">{{ categoryAttributeStatusLabel(statusTarget) }}</el-tag>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="statusForm.changeReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，最多 1000 个字符"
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
.cat-attr-page__alert {
  margin-bottom: 12px;
}

.cat-attr-page__filter {
  margin-bottom: 12px;
}

.cat-attr-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.cat-attr-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.cat-attr-page__title {
  font-weight: 600;
}

.cat-attr-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
