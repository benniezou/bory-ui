<script setup name="GadAffairServiceCategory" lang="ts">
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createServiceCategory,
  disableServiceCategory,
  enableServiceCategory,
  getServiceCategory,
  listServiceCategories,
  updateServiceCategory
} from '@/api/gad/affair/service-category'
import {
  SERVICE_CATEGORY_STATUS_OPTIONS,
  serviceCategoryStatusLabel,
  serviceCategoryStatusTagType,
  type ServiceCategoryUpsertPayload,
  type ServiceCategoryVO
} from '@/types/gad/affair/service-category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-09 行政事务 - 行政服务分类页面（菜单组件 gad/affair/service-category/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:affair:category:list',
  query: 'gad:affair:category:query',
  add: 'gad:affair:category:add',
  edit: 'gad:affair:category:edit',
  status: 'gad:affair:category:status'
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

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ServiceCategoryVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  status: '',
  parentId: '',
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
  const parentId = query.parentId.trim()
  if (parentId !== '' && !/^\d+$/.test(parentId)) {
    ElMessage.warning('上级分类ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listServiceCategories({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      status: query.status || undefined,
      parentId: parentId || undefined,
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
  query.status = ''
  query.parentId = ''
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

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ServiceCategoryVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: ServiceCategoryVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看服务分类详情的权限')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getServiceCategory(row.id, companyKey.value)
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

watch(detailVisible, (visible: boolean) => {
  if (!visible) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
})

// ---------------------------------------------------------------- 新建 / 编辑

interface CategoryFormModel {
  categoryCode: string
  categoryName: string
  parentId: string
  description: string
  sortOrder: number | undefined
  status: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const editingId = ref('')
const editingStatus = ref('')
const formRef = ref<FormInstance>()
let formLoadSeq = 0

const form = reactive<CategoryFormModel>({
  categoryCode: '',
  categoryName: '',
  parentId: '',
  description: '',
  sortOrder: 0,
  status: 'ACTIVE'
})

function resetForm(): void {
  Object.assign(form, {
    categoryCode: '',
    categoryName: '',
    parentId: '',
    description: '',
    sortOrder: 0,
    status: 'ACTIVE'
  })
  editingId.value = ''
  editingStatus.value = ''
}

function validateParentId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  if (!/^\d+$/.test(text)) {
    callback(new Error('上级分类ID必须为数字'))
    return
  }
  if (formMode.value === 'edit' && text === editingId.value) {
    callback(new Error('上级分类不能是自身'))
    return
  }
  callback()
}

const rules: FormRules = {
  categoryCode: [
    { required: true, message: '请输入分类编码', trigger: 'blur' },
    { max: 64, message: '分类编码不能超过 64 个字符', trigger: 'blur' }
  ],
  categoryName: [
    { required: true, message: '请输入分类名称', trigger: 'blur' },
    { max: 128, message: '分类名称不能超过 128 个字符', trigger: 'blur' }
  ],
  parentId: [{ validator: validateParentId, trigger: 'blur' }],
  description: [{ max: 1000, message: '分类描述不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增服务分类的权限')
    return
  }
  formLoadSeq += 1
  formMode.value = 'create'
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: ServiceCategoryVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑服务分类的权限')
    return
  }
  formMode.value = 'edit'
  resetForm()
  editingId.value = row.id
  editingStatus.value = row.status ?? ''
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
  const seq = formLoadSeq + 1
  formLoadSeq = seq
  formLoading.value = true
  try {
    const detailData = await getServiceCategory(row.id, companyKey.value)
    if (seq !== formLoadSeq) return
    Object.assign(form, {
      categoryCode: detailData.categoryCode ?? '',
      categoryName: detailData.categoryName ?? '',
      parentId: detailData.parentId ?? '',
      description: detailData.description ?? '',
      sortOrder: detailData.sortOrder ?? 0,
      status: detailData.status ?? 'ACTIVE'
    })
    editingStatus.value = detailData.status ?? ''
  } catch (error) {
    if (seq !== formLoadSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formLoadSeq) formLoading.value = false
  }
}

watch(formVisible, (visible: boolean) => {
  if (!visible) {
    formLoadSeq += 1
    formLoading.value = false
  }
})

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
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法保存服务分类')
    return
  }
  const payload: ServiceCategoryUpsertPayload = {
    companyId: companyKey.value,
    categoryCode: form.categoryCode.trim(),
    categoryName: form.categoryName.trim(),
    parentId: form.parentId.trim() || null,
    description: form.description.trim() || null,
    sortOrder: form.sortOrder ?? null,
    status: formMode.value === 'create' ? form.status : null
  }
  formSubmitting.value = true
  try {
    if (formMode.value === 'edit') {
      if (editingId.value === '') throw new Error('缺少服务分类 ID')
      await updateServiceCategory(editingId.value, payload)
      ElMessage.success('服务分类已更新')
    } else {
      await createServiceCategory(payload)
      ElMessage.success('服务分类已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 启用 / 停用

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref<'enable' | 'disable'>('disable')
const statusRow = ref<ServiceCategoryVO | null>(null)
const statusReason = ref('')
const statusTitle = ref('')

function openStatus(row: ServiceCategoryVO, target: 'enable' | 'disable'): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更服务分类状态的权限')
    return
  }
  statusRow.value = row
  statusTarget.value = target
  statusReason.value = ''
  statusTitle.value = target === 'enable' ? '启用服务分类' : '停用服务分类'
  statusVisible.value = true
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const row = statusRow.value
  if (!row) return
  const reason = statusReason.value.trim()
  if (reason.length > 1000) {
    ElMessage.warning('原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    if (statusTarget.value === 'enable') {
      await enableServiceCategory(row.id, companyKey.value, { reason: reason || null })
      ElMessage.success('服务分类已启用')
    } else {
      await disableServiceCategory(row.id, companyKey.value, { reason: reason || null })
      ElMessage.success('服务分类已停用')
    }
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
  listRequestSeq += 1
  loading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  formLoadSeq += 1
  formVisible.value = false
  formLoading.value = false
  statusVisible.value = false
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
  <div class="category-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="category-page__alert"
      title="当前未解析到公司上下文，无法查询或维护行政服务分类。请先选择公司后再操作。"
    />

    <el-card shadow="never" class="category-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in SERVICE_CATEGORY_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="上级分类ID">
          <el-input
            v-model="query.parentId"
            clearable
            maxlength="19"
            placeholder="选填，数字ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="分类编码 / 名称"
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
        <div class="category-page__toolbar">
          <span class="category-page__title">行政服务分类</span>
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
        empty-text="暂无服务分类"
      >
        <el-table-column label="分类编码" prop="categoryCode" min-width="140" show-overflow-tooltip />
        <el-table-column label="分类名称" prop="categoryName" min-width="160" show-overflow-tooltip />
        <el-table-column label="上级分类ID" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.parentId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="分类路径" prop="categoryPath" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.categoryPath || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="排序" width="80" align="center">
          <template #default="{ row }">
            {{ row.sortOrder ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="serviceCategoryStatusTagType(row.status)" size="small">
              {{ serviceCategoryStatusLabel(row.status) }}
            </el-tag>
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
              :type="row.status === 'ACTIVE' ? 'danger' : 'success'"
              size="small"
              @click="openStatus(row, row.status === 'ACTIVE' ? 'disable' : 'enable')"
            >
              {{ row.status === 'ACTIVE' ? '停用' : '启用' }}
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

    <el-drawer
      v-model="formVisible"
      :title="formMode === 'edit' ? '编辑服务分类' : '新增服务分类'"
      size="620px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="formLoading" class="category-form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="category-form__alert"
          title="分类编码在公司内唯一；上级分类须为同公司分类且不能形成循环；新增默认启用，修改不改变启停状态。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
          <el-form-item label="分类编码" prop="categoryCode">
            <el-input v-model="form.categoryCode" maxlength="64" placeholder="如 OFFICE_ADMIN" />
          </el-form-item>
          <el-form-item label="分类名称" prop="categoryName">
            <el-input v-model="form.categoryName" maxlength="128" placeholder="请输入分类名称" />
          </el-form-item>
          <el-form-item label="上级分类ID" prop="parentId">
            <el-input v-model="form.parentId" maxlength="19" placeholder="选填，数字ID，留空为顶级分类" />
          </el-form-item>
          <el-form-item label="排序号">
            <el-input-number
              v-model="form.sortOrder"
              :min="0"
              :step="1"
              :precision="0"
              controls-position="right"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item v-if="formMode === 'create'" label="初始状态">
            <el-select v-model="form.status" style="width: 180px">
              <el-option
                v-for="item in SERVICE_CATEGORY_STATUS_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item v-else label="当前状态">
            <el-tag :type="serviceCategoryStatusTagType(editingStatus)" size="small">
              {{ serviceCategoryStatusLabel(editingStatus) }}
            </el-tag>
            <span class="category-form__hint">启停状态请通过列表「启用 / 停用」操作变更。</span>
          </el-form-item>
          <el-form-item label="分类描述" prop="description">
            <el-input
              v-model="form.description"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="选填，分类用途说明"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="category-form__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增分类' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer
      v-model="detailVisible"
      title="服务分类详情"
      size="560px"
      append-to-body
    >
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border size="small">
          <el-descriptions-item label="分类编码" :span="2">
            {{ detail.categoryCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="分类名称" :span="2">
            {{ detail.categoryName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="上级分类ID">
            {{ detail.parentId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="serviceCategoryStatusTagType(detail.status)" size="small">
              {{ serviceCategoryStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="分类路径" :span="2">
            {{ detail.categoryPath || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="排序号">
            {{ detail.sortOrder ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="公司ID">
            {{ detail.companyId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="更新时间">
            {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="分类描述" :span="2">
            {{ detail.description || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="statusVisible"
      :title="statusTitle"
      width="460px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="category-status__tip">
        目标分类：{{ statusRow?.categoryName || '—' }}（{{ statusRow?.categoryCode || '—' }}）
      </p>
      <el-form label-width="80px" @submit.prevent>
        <el-form-item label="原因">
          <el-input
            v-model="statusReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，启停原因说明"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取 消</el-button>
        <el-button
          :type="statusTarget === 'enable' ? 'success' : 'danger'"
          :loading="statusSubmitting"
          @click="submitStatus"
        >
          {{ statusTarget === 'enable' ? '确认启用' : '确认停用' }}
        </el-button>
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
  font-size: 15px;
  font-weight: 600;
}

.category-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.category-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.category-form {
  padding: 0 12px;
}

.category-form__alert {
  margin-bottom: 12px;
}

.category-form__hint {
  margin-left: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.category-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.category-status__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
