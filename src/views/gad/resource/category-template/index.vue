<script setup name="GadResourceCategoryTemplate" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  changeCategoryTemplateStatus,
  createCategoryTemplate,
  getCategoryTemplate,
  listCategoryTemplates,
  updateCategoryTemplate
} from '@/api/gad/resource/category-template'
import {
  CATEGORY_TEMPLATE_BINDING_SCOPE_OPTIONS,
  CATEGORY_TEMPLATE_STATUS_OPTIONS,
  categoryTemplateBindingScopeLabel,
  categoryTemplateBindingScopeTagType,
  categoryTemplateStatusLabel,
  categoryTemplateStatusTagType,
  type CategoryTemplateStatus,
  type CategoryTemplateUpsertPayload,
  type CategoryTemplateVO
} from '@/types/gad/resource/category-template'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-03 资源分类模板绑定页（菜单组件 gad/resource/category-template/index）。
 *
 * - 列表支持分类ID、模板ID、绑定范围、状态筛选，按排序号与ID升序展示；
 * - 新增/编辑：分类ID与模板ID必填，绑定范围默认 DEFAULT，生效开始不得晚于结束；
 * - 同一分类与模板组合唯一；状态仅支持启用↔停用互转。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:resource:category-template:list',
  query: 'gad:resource:category-template:query',
  add: 'gad:resource:category-template:add',
  edit: 'gad:resource:category-template:edit',
  status: 'gad:resource:category-template:status'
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

function isPositiveId(text: string): boolean {
  return /^[1-9]\d*$/.test(text)
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CategoryTemplateVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  categoryId: '',
  templateId: '',
  bindingScope: '',
  status: ''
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
  const templateId = query.templateId.trim()
  if (templateId !== '' && !isPositiveId(templateId)) {
    ElMessage.warning('属性模板ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCategoryTemplates({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      categoryId: categoryId || undefined,
      templateId: templateId || undefined,
      bindingScope: query.bindingScope.trim() || undefined,
      status: query.status.trim() || undefined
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
  const templateId = query.templateId.trim()
  if (templateId !== '' && !isPositiveId(templateId)) {
    ElMessage.warning('属性模板ID必须为正整数')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.categoryId = ''
  query.templateId = ''
  query.bindingScope = ''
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

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const saving = ref(false)
const currentId = ref('')

interface CategoryTemplateFormState {
  categoryId: string
  templateId: string
  bindingScope: string
  sortOrder: number
  effectiveFrom: string
  effectiveTo: string
}

const form = reactive<CategoryTemplateFormState>({
  categoryId: '',
  templateId: '',
  bindingScope: 'DEFAULT',
  sortOrder: 0,
  effectiveFrom: '',
  effectiveTo: ''
})

let formRequestSeq = 0

function resetForm(): void {
  form.categoryId = ''
  form.templateId = ''
  form.bindingScope = 'DEFAULT'
  form.sortOrder = 0
  form.effectiveFrom = ''
  form.effectiveTo = ''
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增分类模板绑定权限')
    return
  }
  formRequestSeq += 1
  formLoading.value = false
  resetForm()
  formMode.value = 'create'
  currentId.value = ''
  formVisible.value = true
}

async function openEdit(row: CategoryTemplateVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑分类模板绑定权限')
    return
  }
  resetForm()
  formMode.value = 'edit'
  currentId.value = row.id
  form.categoryId = row.categoryId ?? ''
  form.templateId = row.templateId ?? ''
  form.bindingScope = row.bindingScope ?? 'DEFAULT'
  form.sortOrder = row.sortOrder ?? 0
  form.effectiveFrom = row.effectiveFrom ?? ''
  form.effectiveTo = row.effectiveTo ?? ''
  formVisible.value = true
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const detail = await getCategoryTemplate(row.id)
    if (seq !== formRequestSeq) return
    form.categoryId = detail.categoryId ?? ''
    form.templateId = detail.templateId ?? ''
    form.bindingScope = detail.bindingScope ?? 'DEFAULT'
    form.sortOrder = detail.sortOrder ?? 0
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

function validateForm(): string | null {
  const categoryId = form.categoryId.trim()
  if (categoryId === '') return '请输入资源分类ID'
  if (!isPositiveId(categoryId)) return '资源分类ID必须为正整数'
  const templateId = form.templateId.trim()
  if (templateId === '') return '请输入属性模板ID'
  if (!isPositiveId(templateId)) return '属性模板ID必须为正整数'
  if (form.bindingScope !== '') {
    if (!CATEGORY_TEMPLATE_BINDING_SCOPE_OPTIONS.some((item: { value: string; label: string }) => item.value === form.bindingScope)) {
      return '请选择合法的绑定范围'
    }
  }
  if (!Number.isInteger(form.sortOrder)) return '排序号必须为整数'
  const effectiveFrom = form.effectiveFrom.trim()
  const effectiveTo = form.effectiveTo.trim()
  if (effectiveFrom !== '' && effectiveTo !== '' && effectiveFrom > effectiveTo) {
    return '生效开始时间不得晚于结束时间'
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
  const payload: CategoryTemplateUpsertPayload = {
    categoryId: form.categoryId.trim(),
    templateId: form.templateId.trim(),
    bindingScope: form.bindingScope.trim() === '' ? 'DEFAULT' : form.bindingScope.trim(),
    sortOrder: form.sortOrder,
    effectiveFrom: form.effectiveFrom.trim() === '' ? null : form.effectiveFrom.trim(),
    effectiveTo: form.effectiveTo.trim() === '' ? null : form.effectiveTo.trim()
  }
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createCategoryTemplate(payload)
      ElMessage.success('分类模板绑定创建成功')
    } else {
      await updateCategoryTemplate(currentId.value, payload)
      ElMessage.success('分类模板绑定更新成功')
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
const detail = ref<CategoryTemplateVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCategoryTemplate(id)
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

function openDetail(row: CategoryTemplateVO): void {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看分类模板绑定详情的权限')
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
const statusTarget = ref<CategoryTemplateStatus>('DISABLED')
const statusRow = ref<CategoryTemplateVO | null>(null)
const statusForm = reactive({
  changeReason: ''
})

function nextStatus(current?: string | null): CategoryTemplateStatus | null {
  if (current === 'ACTIVE') return 'DISABLED'
  if (current === 'DISABLED') return 'ACTIVE'
  return null
}

function statusActionLabel(current?: string | null): string {
  if (current === 'ACTIVE') return '停用'
  if (current === 'DISABLED') return '启用'
  return '状态变更'
}

function openStatus(row: CategoryTemplateVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更分类模板绑定状态的权限')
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
    await changeCategoryTemplateStatus(row.id, {
      targetStatus: statusTarget.value,
      changeReason: reason === '' ? null : reason
    })
    ElMessage.success(`分类模板绑定${statusActionLabel(row.status)}成功`)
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
  <div class="cat-template-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="cat-template-page__alert"
      title="当前未解析到公司上下文，请先选择公司后再查询分类模板绑定。"
    />

    <el-card shadow="never" class="cat-template-page__filter">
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
        <el-form-item label="属性模板ID">
          <el-input
            v-model="query.templateId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="绑定范围">
          <el-select v-model="query.bindingScope" clearable placeholder="全部" style="width: 170px">
            <el-option
              v-for="item in CATEGORY_TEMPLATE_BINDING_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in CATEGORY_TEMPLATE_STATUS_OPTIONS"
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
        <div class="cat-template-page__toolbar">
          <span class="cat-template-page__title">分类模板绑定</span>
          <div class="cat-template-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增绑定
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
        empty-text="暂无分类模板绑定"
      >
        <el-table-column label="资源分类ID" prop="categoryId" min-width="130" show-overflow-tooltip />
        <el-table-column label="属性模板ID" prop="templateId" min-width="130" show-overflow-tooltip />
        <el-table-column label="绑定范围" width="130" align="center">
          <template #default="{ row }">
            <el-tag :type="categoryTemplateBindingScopeTagType(row.bindingScope)" size="small">
              {{ categoryTemplateBindingScopeLabel(row.bindingScope) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="排序" width="75" align="center">
          <template #default="{ row }">
            {{ row.sortOrder ?? 0 }}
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
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="categoryTemplateStatusTagType(row.status)" size="small">
              {{ categoryTemplateStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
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

      <div class="cat-template-page__pagination">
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
      :title="formMode === 'create' ? '新增分类模板绑定' : '编辑分类模板绑定'"
      width="580px"
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <el-form v-loading="formLoading" label-width="110px">
        <el-form-item label="资源分类ID" required>
          <el-input v-model="form.categoryId" clearable maxlength="19" placeholder="正整数ID" />
        </el-form-item>
        <el-form-item label="属性模板ID" required>
          <el-input v-model="form.templateId" clearable maxlength="19" placeholder="正整数ID" />
        </el-form-item>
        <el-form-item label="绑定范围">
          <el-select v-model="form.bindingScope" placeholder="绑定范围" style="width: 100%">
            <el-option
              v-for="item in CATEGORY_TEMPLATE_BINDING_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="排序号">
          <el-input-number v-model="form.sortOrder" :min="0" :precision="0" controls-position="right" />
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
      title="分类模板绑定详情"
      size="620px"
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="资源分类ID">{{ detail.categoryId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="属性模板ID">{{ detail.templateId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="绑定范围">
            <el-tag :type="categoryTemplateBindingScopeTagType(detail.bindingScope)" size="small">
              {{ categoryTemplateBindingScopeLabel(detail.bindingScope) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="排序号">{{ detail.sortOrder ?? 0 }}</el-descriptions-item>
          <el-descriptions-item label="生效开始">{{ formatDateTime(detail.effectiveFrom) }}</el-descriptions-item>
          <el-descriptions-item label="生效结束">{{ formatDateTime(detail.effectiveTo) }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="categoryTemplateStatusTagType(detail.status)" size="small">
              {{ categoryTemplateStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      :model-value="statusVisible"
      :title="`${statusActionLabel(statusRow?.status)}分类模板绑定`"
      width="500px"
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-form label-width="100px">
        <el-form-item label="资源分类ID">{{ statusRow?.categoryId || '—' }}</el-form-item>
        <el-form-item label="属性模板ID">{{ statusRow?.templateId || '—' }}</el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="categoryTemplateStatusTagType(statusRow?.status)" size="small">
            {{ categoryTemplateStatusLabel(statusRow?.status) }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态">
          <el-tag type="primary" size="small">{{ categoryTemplateStatusLabel(statusTarget) }}</el-tag>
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
.cat-template-page__alert {
  margin-bottom: 12px;
}

.cat-template-page__filter {
  margin-bottom: 12px;
}

.cat-template-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.cat-template-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.cat-template-page__title {
  font-weight: 600;
}

.cat-template-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
